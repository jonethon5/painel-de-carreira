import { describe, expect, it } from 'vitest';
import { makeTerm, makeTopic } from '../test/factories';
import {
  dailyQueue,
  dailyReview,
  dailyReviewCount,
  DEFAULT_STUDY_LIMITS,
  studyLimitsOf,
  weightedQuotas,
} from './dailyReview';
import { reviewPatch } from './review';

const TODAY = '2026-12-21';
const limits = { newTermsPerDay: 5, termReviewsPerDay: 2, topicReviewsPerDay: 3 };

const topic = (title: string, reviewDue: string, extra = {}) =>
  makeTopic({ title, reviewDue, status: 'practicing', ...extra });
const term = (name: string, reviewDue: string, extra = {}) =>
  makeTerm({ name, reviewDue, ...extra });

describe('limites do estudo', () => {
  it('padrão: 5 novos, 5 revisões de termos e 5 de tópicos por dia', () => {
    expect(DEFAULT_STUDY_LIMITS).toEqual({
      newTermsPerDay: 5,
      termReviewsPerDay: 5,
      topicReviewsPerDay: 5,
    });
    expect(studyLimitsOf({})).toEqual(DEFAULT_STUDY_LIMITS);
    expect(studyLimitsOf({ studyLimits: limits })).toEqual(limits);
  });
});

describe('revisão de hoje com limite', () => {
  it('pega os mais atrasados até o limite e deixa o resto para amanhã', () => {
    const topics = [
      topic('t-hoje', TODAY),
      topic('t-3dias', '2026-12-18'),
      topic('t-ontem', '2026-12-20'),
      topic('t-1semana', '2026-12-14'),
      topic('t-amanha', '2026-12-22'),
      topic('t-dominado', '2026-12-01', { status: 'mastered' }),
    ];
    const terms = [
      term('w-hoje', TODAY),
      term('w-antigo', '2026-12-10'),
      term('w-ontem', '2026-12-20'),
    ];
    const review = dailyReview(topics, terms, TODAY, limits);
    expect(review.topics.map((t) => t.title)).toEqual(['t-1semana', 't-3dias', 't-ontem']);
    expect(review.terms.map((t) => t.name)).toEqual(['w-antigo', 'w-ontem']);
    expect(review.deferredTopics).toBe(1);
    expect(review.deferredTerms).toBe(1);
    expect(dailyReviewCount(review)).toBe(5);
  });

  it('o que já foi revisado hoje conta no limite', () => {
    const reviewedToday = {
      reviewLog: [
        { at: '2026-12-21T13:00:00.000Z', grade: 'good' as const, days: 3, due: '2026-12-24' },
      ],
    };
    const topics = [
      topic('feito-1', '2026-12-24', reviewedToday),
      topic('feito-2', '2026-12-24', reviewedToday),
      topic('a', '2026-12-19'),
      topic('b', '2026-12-20'),
    ];
    const review = dailyReview(topics, [], TODAY, limits);
    expect(review.doneTopics).toBe(2);
    expect(review.topics.map((t) => t.title)).toEqual(['a']);
    expect(review.deferredTopics).toBe(1);
  });

  it('nada some: o adiado continua vencido e entra primeiro amanhã', () => {
    const topics = ['10', '11', '12', '13'].map((d) => topic(`t${d}`, `2026-12-${d}`));
    const today = dailyReview(topics, [], TODAY, limits);
    expect(today.deferredTopics).toBe(1);
    const tomorrow = dailyReview(
      [...topics.slice(3), topic('novo', '2026-12-22')],
      [],
      '2026-12-22',
      limits,
    );
    expect(tomorrow.topics.map((t) => t.title)).toEqual(['t13', 'novo']);
  });

  it('junta tópicos e termos numa fila só, pela data', () => {
    const review = dailyReview(
      [topic('t', '2026-12-20')],
      [term('w-antes', '2026-12-19'), term('w-mesmo-dia', '2026-12-20')],
      TODAY,
      limits,
    );
    expect(dailyQueue(review).map((item) => item.kind)).toEqual(['term', 'topic', 'term']);
  });
});

describe('limite de tópicos dividido pela ordem das trilhas', () => {
  const track = (id: string, order: number) => ({
    id,
    order,
    createdAt: '2026-12-01T12:00:00.000Z',
  });
  const java = track('java', 0);
  const ts = track('ts', 1);
  const sql = track('sql', 2);
  const node = track('node', 3);
  /** `count` tópicos vencidos da trilha: o 1º com `late` dias de atraso, um a menos cada (até hoje). */
  const due = (trackId: string, count: number, late: number) =>
    Array.from({ length: count }, (_, i) =>
      topic(`${trackId}-${i + 1}`, addDays(-Math.max(0, late - i)), { trackId, order: i }),
    );
  const addDays = (n: number) => {
    const d = new Date(`${TODAY}T12:00:00`);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const five = { ...limits, topicReviewsPerDay: 5 };
  const share = (review: ReturnType<typeof dailyReview>) =>
    Object.fromEntries(review.byTrack.map((t) => [t.trackId, t.count]));

  it('pesos N…1, arredondados para somar exatamente o limite', () => {
    expect(weightedQuotas(4, 10)).toEqual([4, 3, 2, 1]);
    expect(weightedQuotas(3, 5)).toEqual([2, 2, 1]);
    expect(weightedQuotas(4, 5)).toEqual([2, 2, 1, 0]);
    expect(weightedQuotas(1, 5)).toEqual([5]);
    for (let n = 1; n <= 8; n += 1) {
      for (let limit = 1; limit <= 30; limit += 1) {
        const quotas = weightedQuotas(n, limit);
        expect(quotas.reduce((a, b) => a + b, 0)).toBe(limit);
        // A de cima nunca recebe menos que a de baixo.
        quotas.slice(1).forEach((q, i) => expect(q).toBeLessThanOrEqual(quotas[i] ?? 0));
      }
    }
  });

  it('simulação: 3 trilhas com atrasados, cotas 2 + 2 + 1 = 5, os mais atrasados de cada uma', () => {
    const topics = [...due('sql', 3, 9), ...due('java', 6, 8), ...due('ts', 4, 7)];
    const review = dailyReview(topics, [], TODAY, five, [java, ts, sql]);
    expect(review.byTrack.map((t) => [t.trackId, t.quota, t.count, t.deferred])).toEqual([
      ['java', 2, 2, 4],
      ['ts', 2, 2, 2],
      ['sql', 1, 1, 2],
    ]);
    expect(review.byTrack.reduce((sum, t) => sum + t.quota, 0)).toBe(5);
    expect(review.topics.map((t) => t.title).sort()).toEqual(
      ['java-1', 'java-2', 'sql-1', 'ts-1', 'ts-2'].sort(),
    );
    expect(review.deferredTopics).toBe(8);
  });

  it('mudar a ordem muda a divisão', () => {
    const topics = [...due('java', 6, 8), ...due('ts', 4, 7), ...due('sql', 3, 9)];
    const review = dailyReview(topics, [], TODAY, five, [
      { ...sql, order: 0 },
      { ...java, order: 1 },
      { ...ts, order: 2 },
    ]);
    expect(share(review)).toEqual({ sql: 2, java: 2, ts: 1 });
  });

  it('vaga que sobra passa para a trilha seguinte na ordem, depois para as outras', () => {
    // Java tem só 1 (cota 2): a sobra vai para TS. SQL tem 1 (cota 1).
    const next = dailyReview(
      [...due('java', 1, 2), ...due('ts', 5, 2), ...due('sql', 1, 2)],
      [],
      TODAY,
      five,
      [java, ts, sql],
    );
    expect(share(next)).toEqual({ java: 1, ts: 3, sql: 1 });
    // A última trilha sobra: volta para as de cima.
    const wrap = dailyReview(
      [...due('java', 4, 2), ...due('ts', 1, 2), ...due('sql', 0, 2)],
      [],
      TODAY,
      five,
      [java, ts, sql],
    );
    expect(share(wrap)).toEqual({ java: 4, ts: 1 });
  });

  it('trilha sem nada para revisar não ocupa vaga', () => {
    const review = dailyReview([...due('java', 5, 2), ...due('sql', 5, 2)], [], TODAY, five, [
      java,
      ts,
      sql,
      node,
    ]);
    // Só 2 trilhas contam: pesos 2 e 1.
    expect(review.byTrack.map((t) => [t.trackId, t.quota])).toEqual([
      ['java', 3],
      ['sql', 2],
    ]);
  });

  it('garantia: mais de 3 dias de atraso numa trilha sem cota ganha 1 vaga no dia', () => {
    const base = [...due('java', 5, 2), ...due('ts', 5, 2), ...due('sql', 5, 2)];
    const tracks = [java, ts, sql, node];
    // Node com 4 dias de atraso: cota 0 vira 1, tirada da maior (empate: TS, a de baixo).
    const late = dailyReview([...base, ...due('node', 1, 4)], [], TODAY, five, tracks);
    expect(share(late)).toEqual({ java: 2, ts: 1, sql: 1, node: 1 });
    expect(late.topics).toHaveLength(5);
    // Com 3 dias de atraso, ainda não: fica para amanhã.
    const notYet = dailyReview([...base, ...due('node', 1, 3)], [], TODAY, five, tracks);
    expect(share(notYet)).toEqual({ java: 2, ts: 2, sql: 1, node: 0 });
    expect(notYet.byTrack.at(-1)?.deferred).toBe(1);
  });

  it('a conta do dia não muda enquanto você revisa: nada entra, nada sai', () => {
    const tracks = [java, ts, sql, node];
    let topics = [
      ...due('java', 5, 2),
      ...due('ts', 5, 2),
      ...due('sql', 5, 2),
      ...due('node', 2, 6),
    ];
    const first = dailyReview(topics, [], TODAY, five, tracks);
    const planned = first.topics.map((t) => t.id);
    const now = new Date(`${TODAY}T15:00:00`);
    for (const [i, id] of planned.entries()) {
      topics = topics.map((t) =>
        t.id === id ? { ...t, ...reviewPatch(t, i % 2 ? 'good' : 'again', TODAY, now) } : t,
      );
      const after = dailyReview(topics, [], TODAY, five, tracks);
      expect(after.topics.map((t) => t.id)).toEqual(planned.slice(i + 1));
      expect(share(after)).toEqual(share(first));
    }
  });
});
