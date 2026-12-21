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
import { newTerm } from '../../domain/terms';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { ExercisePage } from './ExercisePage';
import { ReviewPage } from './ReviewPage';
import { TermPage } from './TermPage';
import { TermsPage } from './TermsPage';
import { TrackPage } from './TrackPage';

vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

const today = toLocalDate(new Date());
const yesterday = addDaysToLocalDate(today, -1);

function renderAt(store: DexieDataStore, path: string) {
  render(
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/aprendizado/revisao" element={<ReviewPage />} />
              <Route path="/aprendizado/termos" element={<TermsPage />} />
              <Route path="/aprendizado/termos/:termId" element={<TermPage />} />
              <Route path="/aprendizado/exercicio/:exerciseId" element={<ExercisePage />} />
              <Route path="/aprendizado/trilha/:trackId" element={<TrackPage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>,
  );
}

const newStore = () => new DexieDataStore(new CareerDatabase(`test-terms-${Math.random()}`));

describe('Revisão de hoje com termos e limites', () => {
  it('junta termos e tópicos, respeita o limite e mostra o que ficou para amanhã', async () => {
    const user = userEvent.setup();
    const store = newStore();
    await store.settings.update({
      studyLimits: { newTermsPerDay: 5, termReviewsPerDay: 1, topicReviewsPerDay: 1 },
    });
    const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    for (const [order, title] of ['for-each', 'switch'].entries()) {
      await store.topics.create({
        ...newTopic(track.id, title, order),
        status: 'practicing',
        reviewDue: today,
      });
    }
    const race = await store.terms.create({
      ...newTerm('Race condition', {
        area: 'Backend',
        meaning: 'Duas execuções disputam o mesmo dado.',
        purpose: 'Saber quando travar.',
      }),
      reviewDue: yesterday,
    });
    await store.terms.create({ ...newTerm('Trigger', { meaning: 'x' }), reviewDue: today });
    await store.terms.create({
      ...newTerm('MVC'),
      reviewDue: yesterday,
      knownAt: new Date().toISOString(),
    });
    await store.terms.create(newTerm('Kanban'));
    renderAt(store, '/aprendizado/revisao');

    // 1 termo + 1 tópico; o termo mais atrasado vem antes. "Já sei" e pendente ficam fora.
    expect(await screen.findByText('1 de 2')).toBeInTheDocument();
    expect(screen.getByText('Faltam 2 · 2 ficaram para amanhã')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Race condition' })).toBeInTheDocument();
    expect(screen.getByText('Termo')).toBeInTheDocument();
    expect(screen.getByText('Explique sem olhar: o que é e para que serve?')).toBeInTheDocument();
    expect(screen.queryByText('Duas execuções disputam o mesmo dado.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar resposta' }));
    expect(screen.getByText('Duas execuções disputam o mesmo dado.')).toBeInTheDocument();
    expect(screen.getByText('Saber quando travar.')).toBeInTheDocument();
    const grades = screen.getByRole('group', { name: 'Nota da revisão' });
    const label = formatDayMonth(addDaysToLocalDate(today, 3));
    await user.click(within(grades).getByRole('button', { name: `Bom: ${label}` }));

    expect(await screen.findByRole('heading', { name: 'for-each' })).toBeInTheDocument();
    expect(screen.getByText('Tópico')).toBeInTheDocument();
    const saved = await store.terms.get(race.id);
    expect(saved).toMatchObject({ reviewDue: addDaysToLocalDate(today, 3), reviewStep: 1 });
    expect(saved?.reviewLog?.map((e) => e.grade)).toEqual(['good']);
    // Termo não cria tarefa em Tarefas.
    expect(await store.tasks.list()).toEqual([]);
  }, 20_000);
});

describe('Glossário de termos', () => {
  it('"Novo termo" cria só com o nome e abre a ficha pendente', async () => {
    const user = userEvent.setup();
    const store = newStore();
    await store.terms.create(newTerm('Kanban', { area: 'Metodologia' }));
    renderAt(store, '/aprendizado/termos');

    const input = await screen.findByPlaceholderText('Novo termo: digite o nome e aperte Enter');
    await user.type(input, 'Idempotência{Enter}');
    expect(await screen.findByRole('button', { name: 'Liberar agora' })).toBeInTheDocument();
    expect(screen.getByLabelText('Termo')).toHaveValue('Idempotência');
    const [created] = (await store.terms.list()).filter((t) => t.name === 'Idempotência');
    expect(created).toMatchObject({ reviewStep: 0, relatedTermIds: [], links: [] });
    expect(created?.reviewDue).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Liberar agora' }));
    await vi.waitFor(async () => {
      expect((await store.terms.get(created?.id ?? ''))?.reviewDue).toBe(today);
    });
  }, 20_000);

  it('importa uma lista com prévia, ignorando os que já existem', async () => {
    const user = userEvent.setup();
    const store = newStore();
    await store.terms.create(newTerm('Kanban'));
    renderAt(store, '/aprendizado/termos');

    await user.click(await screen.findByRole('button', { name: /Importar/ }));
    await user.click(screen.getByLabelText('Lista'));
    await user.paste(
      [
        'Trigger | Banco de dados | Rotina disparada por um evento | Auditar mudanças',
        'kanban | Metodologia',
        'MVC | arquitetura',
      ].join('\n'),
    );
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    expect(screen.getByText('2 termos novos · 1 ignorado')).toBeInTheDocument();
    expect(screen.getByText('Já existe')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Importar 2 termos' }));

    await vi.waitFor(async () => {
      expect((await store.terms.list()).map((t) => t.name).sort()).toEqual([
        'Kanban',
        'MVC',
        'Trigger',
      ]);
    });
    const terms = await store.terms.list();
    expect(terms.find((t) => t.name === 'MVC')?.area).toBe('Arquitetura');
    // Todos entram como pendentes.
    expect(terms.every((t) => t.reviewDue === undefined)).toBe(true);
  }, 20_000);

  it('no exercício, "Termos relacionados" cria e liga um termo pelo nome', async () => {
    const user = userEvent.setup();
    const store = newStore();
    const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const exercise = await store.exercises.create({
      trackId: track.id,
      number: 1,
      title: 'Somar um array',
      topicIds: [],
    });
    renderAt(store, `/aprendizado/exercicio/${exercise.id}`);

    await user.type(
      await screen.findByPlaceholderText('Procurar termo ou criar um novo'),
      'Array{Enter}',
    );
    expect(await screen.findByRole('link', { name: 'Array' })).toBeInTheDocument();
    const [term] = await store.terms.list();
    // Criado ali, o termo entra na trilha do exercício.
    expect(term).toMatchObject({ name: 'Array', exerciseIds: [exercise.id], trackId: track.id });
  }, 20_000);
});

describe('Termos dentro da trilha', () => {
  it('a aba Termos mostra só os da trilha, e o termo criado ali entra nela', async () => {
    const user = userEvent.setup();
    const store = newStore();
    const java = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const ts = await store.tracks.create({ name: 'TypeScript', color: 'blue', order: 1 });
    await store.terms.create(newTerm('Interface', { trackId: java.id, meaning: 'Contrato' }));
    await store.terms.create(newTerm('Interface', { trackId: ts.id, meaning: 'Formato' }));
    await store.terms.create(newTerm('Idempotência'));
    renderAt(store, `/aprendizado/trilha/${java.id}?aba=termos`);

    expect(await screen.findByRole('tab', { name: /Termos/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByRole('button', { name: 'Abrir Interface' })).toBeInTheDocument();
    expect(screen.getByText('Contrato')).toBeInTheDocument();
    expect(screen.queryByText('Formato')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir Idempotência' })).not.toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText('Novo termo de Java: digite o nome e aperte Enter'),
      'Stream{Enter}',
    );
    expect(await screen.findByRole('button', { name: 'Liberar agora' })).toBeInTheDocument();
    expect(screen.getByLabelText('Trilha')).toHaveValue(java.id);
    const stream = (await store.terms.list()).find((t) => t.name === 'Stream');
    expect(stream?.trackId).toBe(java.id);

    // Pode virar termo geral.
    await user.selectOptions(screen.getByLabelText('Trilha'), '');
    await vi.waitFor(async () => {
      expect((await store.terms.get(stream?.id ?? ''))?.trackId).toBeUndefined();
    });
  }, 20_000);

  it('na trilha, o mesmo nome de outra trilha não conta como repetido', async () => {
    const user = userEvent.setup();
    const store = newStore();
    const java = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const ts = await store.tracks.create({ name: 'TypeScript', color: 'blue', order: 1 });
    await store.terms.create(newTerm('Interface', { trackId: ts.id }));
    renderAt(store, `/aprendizado/trilha/${java.id}?aba=termos`);

    await user.type(
      await screen.findByPlaceholderText('Novo termo de Java: digite o nome e aperte Enter'),
      'interface{Enter}',
    );
    expect(await screen.findByRole('button', { name: 'Liberar agora' })).toBeInTheDocument();
    const named = (await store.terms.list()).filter((t) => t.name.toLowerCase() === 'interface');
    expect(named.map((t) => t.trackId).sort()).toEqual([java.id, ts.id].sort());

    // Mover para TypeScript, onde já existe, é recusado.
    await user.selectOptions(screen.getByLabelText('Trilha'), ts.id);
    expect(await screen.findByText('Já existe “Interface” nessa trilha')).toBeInTheDocument();
    const mine = (await store.terms.list()).find((t) => t.name === 'interface');
    expect(mine?.trackId).toBe(java.id);
  }, 20_000);
});
