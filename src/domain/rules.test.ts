import { describe, expect, it } from 'vitest';
import { at, makeApplication, makeTask } from '../test/factories';
import {
  applicationFormSchema,
  applicationStatusPatch,
  filterApplications,
  newApplication,
  reachedInterview,
} from './applications';
import { mergeById } from './merge';
import {
  filterTasks,
  newTask,
  nextOccurrence,
  parseTags,
  planTaskStatusChange,
  reviewTask,
  sortTasks,
  taskStatusPatch,
  visibleOnBoard,
} from './tasks';

const NOW = at('2026-12-19T10:00:00');

describe('candidaturas', () => {
  const fields = {
    company: 'Acme',
    role: 'Estágio Back-end',
    source: 'gupy',
    type: 'internship',
    workModel: 'hybrid',
    status: 'applied',
  } as const;

  it('preenche a data da candidatura ao criar como Aplicada', () => {
    const app = newApplication(fields, NOW);
    expect(app.appliedDate).toBe('2026-12-19');
    expect(app.statusHistory).toEqual([{ status: 'applied', at: NOW.toISOString() }]);
  });

  it('não preenche a data quando ainda está A aplicar', () => {
    expect(newApplication({ ...fields, status: 'to_apply' }, NOW).appliedDate).toBeUndefined();
  });

  it('exige motivo ao encerrar, no formulário e na mudança de status', () => {
    expect(applicationFormSchema.safeParse({ ...fields, status: 'closed' }).success).toBe(false);
    expect(
      applicationFormSchema.safeParse({ ...fields, status: 'closed', closeReason: 'rejected' })
        .success,
    ).toBe(true);
    expect(() => applicationStatusPatch(makeApplication(), 'closed', NOW)).toThrow();
  });

  it('registra o histórico e preenche a data ao aplicar', () => {
    const app = makeApplication({ status: 'to_apply', appliedDate: undefined, statusHistory: [] });
    const patch = applicationStatusPatch(app, 'applied', NOW);
    expect(patch.status).toBe('applied');
    expect(patch.appliedDate).toBe('2026-12-19');
    expect(patch.statusHistory).toHaveLength(1);
  });

  it('mantém a data original ao avançar e limpa o motivo ao reabrir', () => {
    const app = makeApplication({ status: 'closed', closeReason: 'no_response' });
    const patch = applicationStatusPatch(app, 'interview', NOW);
    expect(patch.appliedDate).toBeUndefined();
    expect(patch.closeReason).toBeUndefined();
    expect('closeReason' in patch).toBe(true);
  });

  it('lembra que passou por entrevista mesmo depois de encerrada', () => {
    const app = makeApplication({
      status: 'closed',
      closeReason: 'rejected',
      statusHistory: [
        { status: 'applied', at: '2026-12-01T10:00:00.000Z' },
        { status: 'interview', at: '2026-12-05T10:00:00.000Z' },
        { status: 'closed', at: '2026-12-10T10:00:00.000Z' },
      ],
    });
    expect(reachedInterview(app)).toBe(true);
    expect(reachedInterview(makeApplication())).toBe(false);
  });

  it('busca sem acento e filtra por fonte e tipo', () => {
    const apps = [
      makeApplication({ company: 'Estágio Corp', source: 'gupy', type: 'internship' }),
      makeApplication({ company: 'Outra', source: 'linkedin', type: 'junior' }),
    ];
    expect(filterApplications(apps, { query: 'estagio', sources: [], types: [] })).toHaveLength(1);
    expect(
      filterApplications(apps, { query: '', sources: ['linkedin'], types: [] })[0]?.company,
    ).toBe('Outra');
    expect(
      filterApplications(apps, { query: '', sources: [], types: ['junior', 'internship'] }),
    ).toHaveLength(2);
  });
});

describe('tarefas', () => {
  it('marca e limpa a data de conclusão', () => {
    const done = taskStatusPatch(makeTask(), 'done', NOW);
    expect(done.completedAt).toBe(NOW.toISOString());
    const reopened = taskStatusPatch(makeTask({ status: 'done', completedAt: 'x' }), 'todo', NOW);
    expect(reopened.completedAt).toBeUndefined();
    expect('completedAt' in reopened).toBe(true);
  });

  it('cria tarefa já concluída com data de conclusão', () => {
    const task = newTask(
      { title: 'A', category: 'other', status: 'done', tags: [], recurrence: 'none' },
      NOW,
    );
    expect(task.completedAt).toBe(NOW.toISOString());
  });

  it('recorrência diária gera o dia seguinte', () => {
    const task = makeTask({ recurrence: 'daily', dueDate: '2026-12-19', dueTime: '08:00' });
    const next = nextOccurrence(task, '2026-12-19');
    expect(next?.dueDate).toBe('2026-12-20');
    expect(next?.dueTime).toBe('08:00');
    expect(next?.status).toBe('todo');
  });

  it('recorrência semanal pula para a próxima data que não esteja no passado', () => {
    const task = makeTask({ recurrence: 'weekly', dueDate: '2026-12-01' });
    // 01 → 08 → 15 → 22 (a primeira >= 19/12)
    expect(nextOccurrence(task, '2026-12-19')?.dueDate).toBe('2026-12-22');
  });

  it('não gera ocorrência se não repete, se não tem data ou se já gerou', () => {
    expect(nextOccurrence(makeTask({ dueDate: '2026-12-19' }), '2026-12-19')).toBeNull();
    expect(nextOccurrence(makeTask({ recurrence: 'daily' }), '2026-12-19')).toBeNull();
    expect(
      nextOccurrence(
        makeTask({ recurrence: 'daily', dueDate: '2026-12-19', nextOccurrenceId: 'x' }),
        '2026-12-19',
      ),
    ).toBeNull();
  });

  it('"Revisar depois" cria revisão ligada à original', () => {
    const original = makeTask({ id: 'orig', title: 'Collections', tags: ['java'] });
    const review = reviewTask(original, 3, '2026-12-19');
    expect(review).toMatchObject({
      title: 'Revisar: Collections',
      category: 'review',
      dueDate: '2026-12-22',
      reviewOf: 'orig',
      recurrence: 'none',
    });
    // Revisar uma revisão continua ligado à original e não repete o prefixo.
    const again = reviewTask({ ...makeTask({ id: 'r1' }), ...review, id: 'r1' }, 7, '2026-12-22');
    expect(again.title).toBe('Revisar: Collections');
    expect(again.reviewOf).toBe('orig');
  });

  it('separa etiquetas sem repetir', () => {
    expect(parseTags(' java, SQL ,java,, Spring ')).toEqual(['java', 'SQL', 'Spring']);
  });
});

describe('mesclar por id', () => {
  it('vence o updatedAt mais recente', () => {
    const local = [
      makeTask({ id: 'a', title: 'local novo', updatedAt: '2026-12-10T00:00:00.000Z' }),
      makeTask({ id: 'b', title: 'local velho', updatedAt: '2026-12-01T00:00:00.000Z' }),
    ];
    const incoming = [
      makeTask({ id: 'a', title: 'backup velho', updatedAt: '2026-12-05T00:00:00.000Z' }),
      makeTask({ id: 'b', title: 'backup novo', updatedAt: '2026-12-08T00:00:00.000Z' }),
      makeTask({ id: 'c', title: 'só no backup' }),
    ];
    const titles = mergeById(local, incoming)
      .map((t) => t.title)
      .sort();
    expect(titles).toEqual(['backup novo', 'local novo', 'só no backup']);
  });
});

describe('tarefas: mudança de status, quadro, filtro e ordem', () => {
  const now = at('2026-12-19T10:00:00');

  it('concluir tarefa recorrente devolve a próxima ocorrência', () => {
    const task = makeTask({ recurrence: 'weekly', dueDate: '2026-12-19' });
    const { patch, next } = planTaskStatusChange(task, 'done', now, '2026-12-19');
    expect(patch.status).toBe('done');
    expect(patch.completedAt).toBe(now.toISOString());
    expect(next?.dueDate).toBe('2026-12-26');
    expect(next?.status).toBe('todo');
  });

  it('não gera próxima ao concluir tarefa simples, ao reabrir ou se já gerou', () => {
    expect(planTaskStatusChange(makeTask(), 'done', now, '2026-12-19').next).toBeNull();
    const done = makeTask({ recurrence: 'daily', dueDate: '2026-12-19', status: 'done' });
    expect(planTaskStatusChange(done, 'todo', now, '2026-12-19').next).toBeNull();
    const generated = makeTask({
      recurrence: 'daily',
      dueDate: '2026-12-19',
      nextOccurrenceId: 'x',
    });
    expect(planTaskStatusChange(generated, 'done', now, '2026-12-19').next).toBeNull();
  });

  it('o quadro esconde concluídas há mais de 7 dias', () => {
    expect(visibleOnBoard(makeTask(), now)).toBe(true);
    const recent = makeTask({
      status: 'done',
      completedAt: at('2026-12-13T10:00:00').toISOString(),
    });
    const old = makeTask({ status: 'done', completedAt: at('2026-12-11T10:00:00').toISOString() });
    expect(visibleOnBoard(recent, now)).toBe(true);
    expect(visibleOnBoard(old, now)).toBe(false);
  });

  it('filtra por texto sem acento, tags, categoria e status', () => {
    const tasks = [
      makeTask({ title: 'Exercícios de laço', tags: ['java'], category: 'exercise' }),
      makeTask({ title: 'Ler sobre SQL', category: 'study', status: 'done' }),
    ];
    const base = { query: '', categories: [], statuses: [] };
    expect(filterTasks(tasks, { ...base, query: 'exercicios' })).toHaveLength(1);
    expect(filterTasks(tasks, { ...base, query: 'JAVA' })).toHaveLength(1);
    expect(filterTasks(tasks, { ...base, categories: ['study'] })[0]?.title).toBe('Ler sobre SQL');
    expect(filterTasks(tasks, { ...base, statuses: ['todo', 'doing'] })).toHaveLength(1);
  });

  it('ordena pendentes pela entrega, sem data depois e concluídas no fim', () => {
    const sorted = sortTasks([
      makeTask({ title: 'feita', status: 'done', completedAt: '2026-12-18T10:00:00.000Z' }),
      makeTask({ title: 'sem data' }),
      makeTask({ title: 'sexta', dueDate: '2026-12-25' }),
      makeTask({ title: 'hoje cedo', dueDate: '2026-12-19', dueTime: '08:00' }),
      makeTask({ title: 'hoje', dueDate: '2026-12-19' }),
    ]);
    expect(sorted.map((t) => t.title)).toEqual(['hoje cedo', 'hoje', 'sexta', 'sem data', 'feita']);
  });
});
