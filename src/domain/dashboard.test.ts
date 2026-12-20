import { describe, expect, it } from 'vitest';
import { at, makeApplication, makeTask, makeTopic } from '../test/factories';
import {
  applicationFunnel,
  applicationStreak,
  buildSummary,
  dailyApplications,
  dashboardDeadlines,
  todayTasks,
} from './dashboard';

const today = '2026-12-19';

const sentOn = (...dates: string[]) => dates.map((d) => makeApplication({ appliedDate: d }));

describe('dailyApplications', () => {
  it('conta por dia nos últimos 7 dias, do mais antigo até hoje', () => {
    const apps = [
      ...sentOn('2026-12-19', '2026-12-19', '2026-12-13', '2026-12-12'),
      makeApplication({ status: 'to_apply', appliedDate: undefined }),
    ];
    const days = dailyApplications(apps, today);
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: '2026-12-13', count: 1 });
    expect(days.at(-1)).toEqual({ date: '2026-12-19', count: 2 });
    expect(days.reduce((sum, d) => sum + d.count, 0)).toBe(3);
  });
});

describe('applicationStreak', () => {
  it('conta dias seguidos incluindo hoje', () => {
    const streak = applicationStreak(sentOn('2026-12-19', '2026-12-18', '2026-12-17'), today);
    expect(streak).toEqual({ days: 3, includesToday: true });
  });

  it('não quebra a sequência enquanto hoje ainda não teve candidatura', () => {
    const streak = applicationStreak(sentOn('2026-12-18', '2026-12-17'), today);
    expect(streak).toEqual({ days: 2, includesToday: false });
  });

  it('um dia vazio no meio quebra a sequência', () => {
    expect(applicationStreak(sentOn('2026-12-19', '2026-12-17'), today).days).toBe(1);
    expect(applicationStreak(sentOn('2026-12-16'), today).days).toBe(0);
  });
});

describe('applicationFunnel', () => {
  it('mede quantas enviadas chegaram a teste/entrevista', () => {
    const funnel = applicationFunnel([
      makeApplication({ status: 'to_apply', appliedDate: undefined }),
      makeApplication({ status: 'applied' }),
      makeApplication({ status: 'applied' }),
      makeApplication({ status: 'interview' }),
      makeApplication({
        status: 'closed',
        closeReason: 'rejected',
        statusHistory: [
          { status: 'applied', at: '2026-12-01T12:00:00.000Z' },
          { status: 'interview', at: '2026-12-05T12:00:00.000Z' },
          { status: 'closed', at: '2026-12-09T12:00:00.000Z' },
        ],
      }),
    ]);
    expect(funnel).toEqual({
      toApply: 1,
      sent: 4,
      interviews: 2,
      active: 3,
      closed: 1,
      interviewRate: 50,
    });
  });

  it('sem candidaturas enviadas, a taxa é zero', () => {
    expect(applicationFunnel([]).interviewRate).toBe(0);
  });
});

describe('todayTasks', () => {
  it('separa feitas de hoje e atrasadas', () => {
    const result = todayTasks(
      [
        makeTask({ dueDate: today, status: 'done' }),
        makeTask({ dueDate: today }),
        makeTask({ dueDate: '2026-12-17' }),
        makeTask({ dueDate: '2026-12-17', status: 'done' }),
        makeTask({ dueDate: '2026-12-20' }),
      ],
      today,
    );
    expect(result).toEqual({ total: 2, done: 1, overdue: 1 });
  });
});

describe('dashboardDeadlines', () => {
  it('traz atrasados e os próximos 7 dias, sem os mais distantes', () => {
    const now = at('2026-12-19T09:00');
    const items = dashboardDeadlines(
      [],
      [
        makeTask({ title: 'atrasada', dueDate: '2026-12-15' }),
        makeTask({ title: 'semana', dueDate: '2026-12-24' }),
        makeTask({ title: 'longe', dueDate: '2027-01-10' }),
        makeTask({ title: 'feita', dueDate: '2026-12-20', status: 'done' }),
      ],
      now,
    );
    expect(items.map((i) => i.title)).toEqual(['atrasada', 'semana']);
  });
});

describe('buildSummary', () => {
  it('resume o dia em texto simples', () => {
    const text = buildSummary({
      applications: [
        ...sentOn('2026-12-19', '2026-12-18'),
        makeApplication({
          company: 'Nimbus',
          role: 'Estágio',
          status: 'to_apply',
          appliedDate: undefined,
          deadlineDate: '2026-12-20',
          deadlineTime: '10:00',
        }),
      ],
      tasks: [makeTask({ dueDate: today, status: 'done' }), makeTask({ dueDate: '2026-12-10' })],
      topics: [makeTopic({ status: 'mastered' }), makeTopic({ reviewDue: today })],
      dailyGoal: 10,
      now: at('2026-12-19T09:00'),
      today,
    });
    expect(text).toContain('- Hoje: 1 de 10 (meta)');
    expect(text).toContain('- Últimos 7 dias: 2');
    expect(text).toContain('- Sequência: 2 dias seguidos');
    expect(text).toContain('- Amanhã 10:00 · Nimbus: Estágio');
    expect(text).toContain('(atrasado)');
    expect(text).toContain('Tarefas de hoje: 1 de 1 feitas · 1 atrasada');
    expect(text).toContain('- Revisões para hoje: 1');
    expect(text).toContain('- Tópicos dominados: 1 de 2');
  });

  it('sem tópicos, não mostra a parte de aprendizado', () => {
    const text = buildSummary({
      applications: [],
      tasks: [],
      topics: [],
      dailyGoal: 10,
      now: at('2026-12-19T09:00'),
      today,
    });
    expect(text).toContain('- Nenhum nos próximos 7 dias');
    expect(text).not.toContain('Aprendizado');
  });
});
