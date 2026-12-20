import { describe, expect, it } from 'vitest';
import {
  makeApplication,
  makeAssessment,
  makeDiscipline,
  makeTask,
  makeTopic,
} from '../test/factories';
import { historyByDate, historyItems, historyLabel } from './history';

const empty = { applications: [], tasks: [], topics: [] };

describe('historyItems', () => {
  it('tarefa feita entra no dia em que foi concluída, com a hora local', () => {
    const task = makeTask({
      status: 'done',
      dueDate: '2026-12-18',
      completedAt: '2026-12-18T13:30:00.000Z',
    });
    const [item] = historyItems({ ...empty, tasks: [task] });
    expect(item).toMatchObject({ kind: 'task', date: '2026-12-18', time: '10:30', late: false });
  });

  it('marca atraso quando concluiu depois do prazo', () => {
    const task = makeTask({
      status: 'done',
      dueDate: '2026-12-17',
      dueTime: '18:00',
      completedAt: '2026-12-17T22:00:00.000Z',
    });
    const [item] = historyItems({ ...empty, tasks: [task] });
    expect(item?.late).toBe(true);
    expect(historyLabel(item!)).toBe('Tarefa feita com atraso');
  });

  it('ignora tarefas abertas e reabertas', () => {
    const reopened = makeTask({ status: 'todo', completedAt: '2026-12-17T22:00:00.000Z' });
    expect(historyItems({ ...empty, tasks: [makeTask(), reopened] })).toEqual([]);
  });

  it('candidatura: envio no dia de aplicação, entrevista e encerramento quando mudou', () => {
    const app = makeApplication({
      appliedDate: '2026-12-10',
      status: 'closed',
      statusHistory: [
        { status: 'applied', at: '2026-12-10T12:00:00.000Z' },
        { status: 'interview', at: '2026-12-12T15:00:00.000Z' },
        { status: 'closed', at: '2026-12-15T15:00:00.000Z' },
      ],
    });
    const items = historyItems({ ...empty, applications: [app] });
    expect(items.map((i) => [i.kind, i.date])).toEqual([
      ['sent', '2026-12-10'],
      ['interview', '2026-12-12'],
      ['closed', '2026-12-15'],
    ]);
  });

  it('revisão e domínio do tópico', () => {
    const topic = makeTopic({
      lastReviewedAt: '2026-12-16T12:00:00.000Z',
      masteredAt: '2026-12-14T12:00:00.000Z',
    });
    const kinds = historyItems({ ...empty, topics: [topic] }).map((i) => i.kind);
    expect(kinds).toEqual(['mastered', 'review']);
  });

  it('entrega da faculdade no dia em que entregou, com atraso se passou do fechamento', () => {
    const disc = makeDiscipline({ id: 'd1', name: 'Banco de Dados' });
    const onTime = makeAssessment({
      disciplineId: 'd1',
      closesDate: '2026-12-10',
      submittedDate: '2026-12-09',
    });
    const late = makeAssessment({
      disciplineId: 'd1',
      kind: 'assignment',
      type: 'practical',
      title: 'Trabalho',
      closesDate: '2026-12-10',
      submittedDate: '2026-12-11',
    });
    const items = historyItems({
      ...empty,
      college: { disciplines: [disc], assessments: [onTime, late, makeAssessment()] },
    });
    expect(items.map((i) => [i.date, historyLabel(i)])).toEqual([
      ['2026-12-09', 'Entregue'],
      ['2026-12-11', 'Entregue com atraso'],
    ]);
    expect(items[0]?.title).toBe('Prova Objetiva · Banco de Dados');
  });

  it('agrupa por dia', () => {
    const a = makeTask({ status: 'done', completedAt: '2026-12-18T13:00:00.000Z' });
    const b = makeTask({ status: 'done', completedAt: '2026-12-18T15:00:00.000Z' });
    const map = historyByDate(historyItems({ ...empty, tasks: [a, b] }));
    expect(map.get('2026-12-18')).toHaveLength(2);
  });
});
