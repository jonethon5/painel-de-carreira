import { describe, expect, it } from 'vitest';
import { makeApplication, makeGap, makeMistake, makeTask, makeTopic } from '../test/factories';
import {
  activityCalendar,
  activityLevel,
  closeReasonBreakdown,
  lastActivityDate,
  resultsBy,
  staleApplications,
  studyRecommendations,
} from './insights';

const today = '2026-12-19';

describe('candidaturas paradas', () => {
  const applied = (date: string, extra = {}) =>
    makeApplication({
      appliedDate: date,
      statusHistory: [{ status: 'applied', at: `${date}T12:00:00.000Z` }],
      ...extra,
    });

  it('o último movimento é o mais recente entre envio, status e cobrança', () => {
    const app = applied('2026-12-01', {
      statusHistory: [
        { status: 'applied', at: '2026-12-01T12:00:00.000Z' },
        { status: 'interview', at: '2026-12-05T12:00:00.000Z' },
      ],
      lastFollowUpAt: '2026-12-08T12:00:00.000Z',
    });
    expect(lastActivityDate(app)).toBe('2026-12-08');
  });

  it('lista as paradas há 10 dias ou mais, das mais antigas primeiro', () => {
    const old = applied('2026-12-01');
    const limit = applied('2026-12-09');
    const recent = applied('2026-12-15');
    const closed = applied('2026-11-01', { status: 'closed', closeReason: 'no_response' });
    const result = staleApplications([recent, limit, closed, old], today);
    expect(result.map((r) => [r.app.id, r.idleDays])).toEqual([
      [old.id, 18],
      [limit.id, 10],
    ]);
  });

  it('cobrar retorno tira a candidatura da lista', () => {
    const app = applied('2026-12-01', { lastFollowUpAt: '2026-12-18T12:00:00.000Z' });
    expect(staleApplications([app], today)).toEqual([]);
  });
});

describe('resultsBy', () => {
  const apps = [
    makeApplication({ source: 'linkedin' }),
    makeApplication({ source: 'linkedin', status: 'interview' }),
    makeApplication({ source: 'linkedin', status: 'closed', closeReason: 'rejected' }),
    makeApplication({ source: 'linkedin', status: 'closed', closeReason: 'no_response' }),
    makeApplication({ source: 'gupy', status: 'closed', closeReason: 'more_experience' }),
    makeApplication({ source: 'indeed', status: 'to_apply', appliedDate: undefined }),
  ];

  it('conta enviadas, positivas, negativas e sem resposta por fonte', () => {
    expect(resultsBy(apps, 'source')).toEqual([
      { key: 'linkedin', sent: 4, positive: 1, negative: 1, noResponse: 1, waiting: 1, rate: 25 },
      { key: 'gupy', sent: 1, positive: 0, negative: 1, noResponse: 0, waiting: 0, rate: 0 },
    ]);
  });

  it('agrupa por currículo, com chave vazia para sem currículo', () => {
    const rows = resultsBy(
      [
        makeApplication({ resumeId: 'cv-java', status: 'interview' }),
        makeApplication({ resumeId: 'cv-java' }),
        makeApplication(),
      ],
      'resume',
    );
    expect(rows.map((r) => [r.key, r.sent, r.rate])).toEqual([
      ['cv-java', 2, 50],
      ['', 1, 0],
    ]);
  });
});

describe('closeReasonBreakdown', () => {
  it('conta os motivos das encerradas, do mais comum ao menos', () => {
    const result = closeReasonBreakdown([
      makeApplication({ status: 'closed', closeReason: 'more_experience' }),
      makeApplication({ status: 'closed', closeReason: 'more_experience' }),
      makeApplication({ status: 'closed', closeReason: 'no_response' }),
      makeApplication({ status: 'applied' }),
    ]);
    expect(result).toEqual([
      { reason: 'more_experience', count: 2, percent: 67 },
      { reason: 'no_response', count: 1, percent: 33 },
    ]);
  });
});

describe('studyRecommendations', () => {
  it('prioriza o que você errou na revisão e junta os motivos do mesmo tópico', () => {
    const forgot = makeTopic({
      title: 'String',
      reviewStep: 0,
      lastReviewedAt: '2026-12-18T12:00:00.000Z',
      reviewDue: '2026-12-20',
    });
    const late = makeTopic({ title: 'JOIN', reviewStep: 2, reviewDue: '2026-12-16' });
    const dueToday = makeTopic({ title: 'if', reviewStep: 1, reviewDue: today });
    const result = studyRecommendations({
      topics: [late, forgot, dueToday],
      mistakes: [makeMistake({ topicId: forgot.id }), makeMistake({ topicId: forgot.id })],
      gaps: [],
      today,
    });
    expect(result.map((r) => [r.title, r.reasons])).toEqual([
      ['String', ['não conseguiu explicar na última revisão', '2 erros no diário']],
      ['JOIN', ['revisão atrasada há 3 dias']],
    ]);
  });

  it('um erro só num tópico dominado não vira sugestão; lacunas abertas viram', () => {
    const mastered = makeTopic({ status: 'mastered' });
    const result = studyRecommendations({
      topics: [mastered],
      mistakes: [makeMistake({ topicId: mastered.id })],
      gaps: [
        makeGap({ title: 'Event loop', createdAt: '2026-12-09T12:00:00.000Z' }),
        makeGap({ title: 'Resolvida', resolvedAt: '2026-12-10T12:00:00.000Z' }),
      ],
      today,
    });
    expect(result).toEqual([
      expect.objectContaining({
        kind: 'gap',
        title: 'Event loop',
        reasons: ['lacuna aberta há 10 dias'],
      }),
    ]);
  });
});

describe('activityCalendar', () => {
  it('monta semanas de segunda a domingo e soma a atividade de cada dia', () => {
    const { weeks, activeDays } = activityCalendar(
      {
        applications: [
          makeApplication({ appliedDate: today }),
          makeApplication({ appliedDate: today }),
        ],
        tasks: [
          makeTask({ status: 'done', completedAt: '2026-12-18T15:00:00.000Z' }),
          makeTask({ status: 'todo' }),
        ],
        topics: [makeTopic({ lastReviewedAt: '2026-12-18T15:00:00.000Z' })],
        mistakes: [makeMistake({ date: '2026-01-01' })],
        today,
      },
      4,
    );
    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.[0]?.date).toBe('2026-11-23');
    const lastWeek = weeks[3]!;
    expect(lastWeek.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(lastWeek[4]).toMatchObject({ tasks: 1, reviews: 1, total: 2 });
    expect(lastWeek[5]).toMatchObject({ applications: 2, total: 2 });
    expect(activeDays).toBe(2);
  });

  it('transforma o total em níveis de 0 a 4', () => {
    expect([0, 1, 3, 7, 12].map(activityLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});
