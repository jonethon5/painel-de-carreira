import { describe, expect, it } from 'vitest';
import { at, makeApplication, makeAssessment, makeDiscipline, makeTask } from '../test/factories';
import { alertCount, collectAlerts, upcomingDeadlines } from './alerts';

const now = at('2026-12-19T12:00:00');

describe('resumo de alertas', () => {
  const tasks = [
    makeTask({ title: 'atrasada', dueDate: '2026-12-18' }),
    makeTask({ title: 'hoje cedo', dueDate: '2026-12-19', dueTime: '09:00' }),
    makeTask({ title: 'hoje', dueDate: '2026-12-19', dueTime: '18:00' }),
    makeTask({ title: 'amanhã cedo', dueDate: '2026-12-20', dueTime: '08:00' }),
    makeTask({ title: 'amanhã tarde', dueDate: '2026-12-20', dueTime: '15:00' }),
    makeTask({ title: 'feita', dueDate: '2026-12-18', status: 'done' }),
  ];

  it('separa atrasados, hoje e próximas 24h', () => {
    const summary = collectAlerts([], tasks, now);
    expect(summary.overdue.map((i) => i.title)).toEqual(['atrasada', 'hoje cedo']);
    expect(summary.today.map((i) => i.title)).toEqual(['hoje']);
    expect(summary.next24h.map((i) => i.title)).toEqual(['amanhã cedo']);
    expect(alertCount(summary)).toBe(4);
  });

  it('junta vagas e a faculdade', () => {
    const summary = collectAlerts(
      [makeApplication({ status: 'to_apply', company: 'Nimbus', deadlineDate: '2026-12-19' })],
      [],
      now,
      {
        disciplines: [makeDiscipline({ id: 'web', name: 'Web' })],
        assessments: [
          makeAssessment({ disciplineId: 'web', closesDate: '2026-12-20', closesTime: '10:00' }),
        ],
      },
    );
    expect(summary.today.map((i) => i.kind)).toEqual(['application']);
    expect(summary.next24h.map((i) => i.kind)).toEqual(['assessment']);
  });

  it('lista o que vence nos próximos dias, sem os atrasados', () => {
    const upcoming = upcomingDeadlines([], tasks, now, 1);
    expect(upcoming.map((i) => i.title)).toEqual(['hoje', 'amanhã cedo']);
  });
});
