import { describe, expect, it } from 'vitest';
import {
  at,
  makeApplication,
  makeAssessment,
  makeDiscipline,
  makeTask,
  makeTopic,
} from '../test/factories';
import {
  applicationFunnel,
  applicationStreak,
  applicationsInPeriod,
  buildSummary,
  dailyApplications,
  dailyDetails,
  periodDays,
  periodPhrase,
  periodTotals,
  resolvePeriod,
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

  it('inclui provas e trabalhos pendentes da faculdade, sem os que expiraram ou não contam', () => {
    const now = at('2026-12-19T09:00');
    const web = makeDiscipline({ id: 'web', name: 'Web' });
    const done = makeDiscipline({ id: 'old', name: 'Antiga', status: 'done' });
    const items = dashboardDeadlines([], [], now, {
      disciplines: [web, done],
      assessments: [
        makeAssessment({ disciplineId: 'web', title: 'Trabalho', closesDate: '2026-12-22' }),
        makeAssessment({ disciplineId: 'web', title: 'Expirou', closesDate: '2026-12-10' }),
        makeAssessment({
          disciplineId: 'web',
          title: '2ª chamada',
          call: 'second_call',
          closesDate: '2026-12-21',
        }),
        makeAssessment({ disciplineId: 'old', title: 'De antiga', closesDate: '2026-12-21' }),
      ],
    });
    expect(items.map((i) => [i.kind, i.title, i.disciplineId])).toEqual([
      ['assessment', 'Trabalho · Web', 'web'],
    ]);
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

describe('período do painel', () => {
  it('resolve os atalhos em datas', () => {
    expect(resolvePeriod('today', today)).toEqual({ preset: 'today', start: today, end: today });
    expect(resolvePeriod('yesterday', today)).toMatchObject({
      start: '2026-12-18',
      end: '2026-12-18',
    });
    expect(resolvePeriod('15d', today)).toMatchObject({ start: '2026-12-05', end: today });
    expect(resolvePeriod('90d', today).start).toBe('2026-09-21');
  });

  it('período personalizado aceita datas invertidas e cai em 7 dias quando é inválido', () => {
    expect(resolvePeriod('custom', today, { start: '2026-11-15', end: '2026-11-01' })).toEqual({
      preset: 'custom',
      start: '2026-11-01',
      end: '2026-11-15',
    });
    expect(resolvePeriod('custom', today, { start: 'ontem', end: today })).toMatchObject({
      preset: '7d',
      start: '2026-12-13',
    });
    expect(resolvePeriod('qualquer', today).preset).toBe('7d');
  });

  it('período personalizado longo é cortado em um ano', () => {
    const period = resolvePeriod('custom', today, { start: '2020-01-01', end: today });
    expect(periodDays(period)).toHaveLength(366);
  });

  it('filtra pela data de envio, ou pelo cadastro de quem ainda não foi enviada', () => {
    const period = resolvePeriod('7d', today);
    const inside = makeApplication({ appliedDate: '2026-12-15' });
    const outside = makeApplication({ appliedDate: '2026-12-01' });
    const draft = makeApplication({
      status: 'to_apply',
      appliedDate: undefined,
      createdAt: '2026-12-18T15:00:00.000Z',
    });
    expect(applicationsInPeriod([inside, outside, draft], period)).toEqual([inside, draft]);
  });

  it('junta o que aconteceu em cada dia', () => {
    const period = resolvePeriod('custom', today, { start: '2026-12-18', end: today });
    const sent = makeApplication({ company: 'Nimbus', appliedDate: '2026-12-18' });
    const days = dailyDetails(
      [sent, makeApplication({ appliedDate: '2026-12-01' })],
      [makeTask({ status: 'done', completedAt: '2026-12-19T15:00:00.000Z' })],
      [makeTopic({ lastReviewedAt: '2026-12-19T13:00:00.000Z' })],
      period,
    );
    expect(days).toEqual([
      { date: '2026-12-18', sent: [sent], tasksDone: 0, reviews: 0 },
      { date: today, sent: [], tasksDone: 1, reviews: 1 },
    ]);
  });

  it('soma os totais do período para os KPIs', () => {
    const period = resolvePeriod('custom', today, { start: '2026-12-17', end: today });
    const days = dailyDetails(
      sentOn('2026-12-17', '2026-12-17', today),
      [makeTask({ status: 'done', completedAt: '2026-12-18T15:00:00.000Z' })],
      [makeTopic({ lastReviewedAt: '2026-12-19T13:00:00.000Z' })],
      period,
    );
    expect(periodTotals(days, 3)).toEqual({
      days: 3,
      sent: 3,
      goal: 9,
      activeDays: 2,
      tasksDone: 1,
      reviews: 1,
    });
  });

  it('descreve o período numa frase', () => {
    expect(periodPhrase(resolvePeriod('today', today))).toBe('hoje');
    expect(periodPhrase(resolvePeriod('yesterday', today))).toBe('ontem');
    expect(periodPhrase(resolvePeriod('30d', today))).toBe('em 30 dias');
    expect(periodPhrase(resolvePeriod('custom', today, { start: '2026-12-01', end: today }))).toBe(
      'no período',
    );
  });
});
