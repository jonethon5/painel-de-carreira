import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../app/ConfirmProvider';
import { DataProvider } from '../../app/DataProvider';
import { ToastProvider } from '../../app/ToastProvider';
import { addDaysToLocalDate, formatDayMonth, toLocalDate } from '../../domain/dates';
import { newTopic } from '../../domain/learning';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { ExercisePage } from './ExercisePage';
import { ReviewPage } from './ReviewPage';

vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

const today = toLocalDate(new Date());

async function setup(path: (ids: { exerciseId: string }) => string) {
  const store = new DexieDataStore(new CareerDatabase(`test-review-${Math.random()}`));
  const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
  const due = await store.topics.create({
    ...newTopic(track.id, 'for-each', 0),
    explanation: 'Percorre a coleção sem índice.',
    questions: [
      { id: 'q1', question: 'Quando não usar for-each?', answer: 'Quando preciso do índice.' },
    ],
    reviewDue: today,
    reviewStep: 1,
  });
  const mastered = await store.topics.create({
    ...newTopic(track.id, 'if/else', 1),
    status: 'mastered',
    reviewDue: today,
  });
  const fresh = await store.topics.create(newTopic(track.id, 'Strings', 2));
  const exercise = await store.exercises.create({
    trackId: track.id,
    number: 1,
    title: 'Somar um array',
    difficulty: 'easy',
    topicIds: [due.id, mastered.id, fresh.id],
  });
  await store.tasks.create({
    title: 'Revisar: for-each',
    category: 'review',
    status: 'todo',
    dueDate: today,
    tags: ['Java'],
    recurrence: 'none',
    topicId: due.id,
  });
  render(
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={[path({ exerciseId: exercise.id })]}>
            <Routes>
              <Route path="/aprendizado/revisao" element={<ReviewPage />} />
              <Route path="/aprendizado/exercicio/:exerciseId" element={<ExercisePage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>,
  );
  return { store, due, mastered, fresh };
}

describe('Revisão do tópico (estilo Anki)', () => {
  it('mostra perguntas, explicação e exercícios; a nota agenda e troca a tarefa', async () => {
    const user = userEvent.setup();
    const { store, due } = await setup(() => '/aprendizado/revisao');

    // Só o tópico na fila: o Dominado fica de fora.
    expect(await screen.findByRole('heading', { name: 'for-each' })).toBeInTheDocument();
    expect(screen.getByText('1 de 1')).toBeInTheDocument();
    expect(screen.getByText('Quando não usar for-each?')).toBeInTheDocument();
    expect(screen.queryByText('Quando preciso do índice.')).not.toBeInTheDocument();
    expect(screen.queryByText('Percorre a coleção sem índice.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /01.*Somar um array/ })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Nota da revisão' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar resposta' }));
    expect(screen.getByText('Quando preciso do índice.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mostrar minha explicação' }));
    expect(screen.getByText('Percorre a coleção sem índice.')).toBeInTheDocument();

    // Cada botão mostra a data da próxima revisão (estava no passo de 3 dias).
    const grades = screen.getByRole('group', { name: 'Nota da revisão' });
    const label = (days: number) => formatDayMonth(addDaysToLocalDate(today, days));
    expect(within(grades).getByRole('button', { name: `Errei: ${label(1)}` })).toBeInTheDocument();
    expect(
      within(grades).getByRole('button', { name: `Difícil: ${label(3)}` }),
    ).toBeInTheDocument();
    expect(within(grades).getByRole('button', { name: `Fácil: ${label(21)}` })).toBeInTheDocument();
    await user.click(within(grades).getByRole('button', { name: `Bom: ${label(7)}` }));

    expect(await screen.findByText('Revisão concluída')).toBeInTheDocument();
    const saved = await store.topics.get(due.id);
    expect(saved).toMatchObject({ reviewDue: addDaysToLocalDate(today, 7), reviewStep: 2 });
    expect(saved?.reviewLog?.map((e) => e.grade)).toEqual(['good']);
    const tasks = (await store.tasks.list())
      .filter((t) => t.topicId === due.id)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
    expect(tasks.map((t) => [t.status, t.dueDate, t.recurrence])).toEqual([
      ['done', today, 'none'],
      ['todo', addDaysToLocalDate(today, 7), 'none'],
    ]);
  }, 20_000);

  it('no exercício, "Revisar os tópicos em" agenda todos (mantendo a data mais próxima)', async () => {
    const user = userEvent.setup();
    const { store, due, mastered, fresh } = await setup(
      ({ exerciseId }) => `/aprendizado/exercicio/${exerciseId}`,
    );
    const group = await screen.findByRole('group', { name: 'Revisar os tópicos em' });
    await user.click(within(group).getByRole('button', { name: '3 dias' }));

    await vi.waitFor(async () => {
      expect((await store.topics.get(fresh.id))?.reviewDue).toBe(addDaysToLocalDate(today, 3));
    });
    // O que já tinha revisão antes fica com a dele; o Dominado não ganha revisão nova.
    expect((await store.topics.get(due.id))?.reviewDue).toBe(today);
    expect((await store.topics.get(mastered.id))?.reviewDue).toBe(today);
    await vi.waitFor(async () => {
      const reviewTasks = (await store.tasks.list()).filter((t) => t.category === 'review');
      expect(reviewTasks.map((t) => [t.title, t.dueDate]).sort()).toEqual([
        ['Revisar: Strings', addDaysToLocalDate(today, 3)],
        ['Revisar: for-each', today],
      ]);
    });
  }, 20_000);
});
