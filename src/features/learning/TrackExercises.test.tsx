import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../app/ConfirmProvider';
import { DataProvider } from '../../app/DataProvider';
import { ToastProvider } from '../../app/ToastProvider';
import { newTopic } from '../../domain/learning';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { ExercisePage } from './ExercisePage';
import { TopicPage } from './TopicPage';
import { TrackPage } from './TrackPage';

vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

async function setup() {
  const store = new DexieDataStore(new CareerDatabase(`test-ui-${Math.random()}`));
  const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
  const loops = await store.topics.create(newTopic(track.id, 'for-each', 0));
  await store.topics.create(newTopic(track.id, 'Strings', 1));
  await store.exercises.create({
    trackId: track.id,
    number: 1,
    title: 'Soma de pares',
    difficulty: 'easy',
    solvedBy: 'alone',
    topicIds: [loops.id],
  });
  render(
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={[`/aprendizado/trilha/${track.id}?aba=exercicios`]}>
            <Routes>
              <Route path="/aprendizado/trilha/:trackId" element={<TrackPage />} />
              <Route path="/aprendizado/topico/:topicId" element={<TopicPage />} />
              <Route path="/aprendizado/exercicio/:exerciseId" element={<ExercisePage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>,
  );
  return { store, track, loops };
}

describe('Exercícios da trilha', () => {
  it('lista em ordem, cria só com título e dificuldade e liga tópicos', async () => {
    const user = userEvent.setup();
    const { store } = await setup();

    const tab = await screen.findByRole('tab', { name: /Exercícios/ });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    const list = screen.getByRole('list', { name: 'Exercícios de Java' });
    expect(within(list).getByText('01')).toBeInTheDocument();
    expect(within(list).getByText('Soma de pares')).toBeInTheDocument();
    expect(within(list).getByText('for-each')).toBeInTheDocument();
    expect(within(list).getByText('Resolvido sozinho')).toBeInTheDocument();
    expect(screen.getByText('1–1 de 1 exercícios')).toBeInTheDocument();

    // Cadastro rápido: sem dificuldade não cria.
    await user.type(screen.getByLabelText('Título do novo exercício'), 'Contar vogais');
    const create = screen.getByRole('button', { name: 'Criar' });
    expect(create).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Média' }));
    await user.click(create);

    // Abre o exercício novo, 02, sem tópicos ainda.
    expect(await screen.findByLabelText('Título do exercício')).toHaveValue('Contar vogais');
    expect(screen.getAllByText('02').length).toBeGreaterThan(0);
    expect(screen.getByText('Nenhum tópico marcado ainda.')).toBeInTheDocument();

    // Marca um tópico que já existe e cria outro só com o nome.
    await user.click(screen.getByRole('button', { name: 'Strings' }));
    await user.type(screen.getByLabelText('Marcar ou criar tópico'), 'char e códigos');
    await user.click(screen.getByRole('button', { name: 'Criar tópico' }));
    const link = await screen.findByRole('link', { name: 'char e códigos' });
    expect(screen.getByRole('link', { name: 'Strings' })).toBeInTheDocument();

    const saved = (await store.exercises.list()).find((e) => e.title === 'Contar vogais');
    expect(saved).toMatchObject({ number: 2, difficulty: 'medium' });
    expect(saved?.topicIds).toHaveLength(2);
    expect((await store.topics.list()).map((t) => t.title)).toContain('char e códigos');

    // O link leva ao tópico, que lista o exercício com link de volta.
    await user.click(link);
    const used = await screen.findByRole('list', { name: 'Exercícios que usaram este tópico' });
    expect(within(used).getByRole('link', { name: /02.*Contar vogais/ })).toBeInTheDocument();
  }, 20_000);
});

describe('Tópicos da trilha', () => {
  it('busca o tópico pelo nome, sem acento nem caixa', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(await screen.findByRole('tab', { name: /Tópicos/ }));
    const search = screen.getByRole('searchbox', { name: 'Buscar tópico pelo nome' });
    await user.type(search, 'STRI');
    const panel = screen.getByRole('tabpanel', { name: /Tópicos/ });
    expect(within(panel).getByRole('link', { name: 'Strings' })).toBeInTheDocument();
    expect(within(panel).queryByRole('link', { name: 'for-each' })).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'nada disso');
    expect(within(panel).getByText('Nenhum tópico com “nada disso”.')).toBeInTheDocument();
  }, 20_000);
});
