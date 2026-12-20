import { describe, expect, it } from 'vitest';
import { at, makeApplication, makeAssessment, makeDiscipline, makeTask } from '../test/factories';
import { calendarItems, calendarTitle, itemsByDate, shiftAnchor } from './calendar';

const now = at('2026-12-19T12:00:00');

describe('calendarItems', () => {
  const app = makeApplication({
    company: 'Nimbus',
    role: 'Estágio',
    deadlineDate: '2026-12-20',
    deadlineTime: '18:00',
  });
  const closed = makeApplication({ status: 'closed', deadlineDate: '2026-12-10' });
  const noDeadline = makeApplication();
  const late = makeTask({ title: 'Atrasada', dueDate: '2026-12-19', dueTime: '09:00' });
  const allDay = makeTask({ title: 'Dia todo', dueDate: '2026-12-19', category: 'project' });
  const done = makeTask({ title: 'Feita', status: 'done', dueDate: '2026-12-18' });
  const noDate = makeTask({ title: 'Sem data' });

  it('junta prazos de candidaturas e tarefas com data, em ordem', () => {
    const items = calendarItems([app, closed, noDeadline], [late, allDay, done, noDate], {
      showDone: false,
      now,
    });
    expect(items.map((i) => i.title)).toEqual(['Dia todo', 'Atrasada', 'Nimbus: Estágio']);
    expect(items[2]).toMatchObject({ kind: 'application', category: 'application', time: '18:00' });
    expect(items[0]).toMatchObject({ category: 'project', late: false });
  });

  it('marca como atrasado só o que está em aberto e já venceu', () => {
    const items = calendarItems([], [late, allDay], { showDone: false, now });
    expect(items.find((i) => i.id === late.id)?.late).toBe(true);
    // Sem hora, vence no fim do dia.
    expect(items.find((i) => i.id === allDay.id)?.late).toBe(false);
  });

  it('mostra concluídas e encerradas quando pedido, sem atraso', () => {
    const items = calendarItems([closed], [done], { showDone: true, now });
    expect(items.map((i) => [i.done, i.late])).toEqual([
      [true, false],
      [true, false],
    ]);
  });

  it('mostra os prazos da faculdade que contam, com o nome da disciplina', () => {
    const college = {
      disciplines: [makeDiscipline({ id: 'web', name: 'Web' })],
      assessments: [
        makeAssessment({
          disciplineId: 'web',
          title: 'Prova',
          closesDate: '2027-01-18',
          closesTime: '22:00',
        }),
        makeAssessment({
          disciplineId: 'web',
          title: '2ª',
          call: 'second_call',
          closesDate: '2027-01-18',
        }),
        makeAssessment({
          disciplineId: 'web',
          title: 'Feita',
          closesDate: '2026-12-10',
          submittedDate: '2026-12-09',
        }),
      ],
    };
    const items = calendarItems([], [], { showDone: false, now, college });
    expect(items).toEqual([
      expect.objectContaining({
        kind: 'assessment',
        title: 'Prova · Web',
        category: 'college',
        disciplineId: 'web',
        late: false,
      }),
    ]);
    const all = calendarItems([], [], { showDone: true, now, college });
    expect(all.map((i) => i.title)).toEqual(['Feita · Web', 'Prova · Web']);
  });

  it('agrupa por dia', () => {
    const map = itemsByDate(calendarItems([app], [late, allDay], { showDone: false, now }));
    expect([...map.keys()]).toEqual(['2026-12-19', '2026-12-20']);
    expect(map.get('2026-12-19')).toHaveLength(2);
  });
});

describe('navegação do calendário', () => {
  it('avança por mês e por semana', () => {
    expect(shiftAnchor('2026-12-19', 'mes', 1)).toBe('2027-01-19');
    expect(shiftAnchor('2026-01-31', 'mes', 1)).toBe('2026-02-28');
    expect(shiftAnchor('2026-12-19', 'semana', -1)).toBe('2026-12-12');
  });

  it('dá título ao mês e à semana', () => {
    expect(calendarTitle('2026-12-19', 'mes')).toBe('dezembro de 2026');
    expect(calendarTitle('2026-12-19', 'semana')).toBe('14 a 20 de dez de 2026');
    expect(calendarTitle('2026-12-02', 'semana')).toBe('30 de nov a 6 de dez de 2026');
    expect(calendarTitle('2026-12-30', 'semana')).toBe('28 de dez de 2026 a 3 de jan de 2027');
  });
});
