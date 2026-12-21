import { describe, expect, it } from 'vitest';
import { makeTerm, makeTopic } from '../test/factories';
import {
  dailyQueue,
  dailyReview,
  dailyReviewCount,
  DEFAULT_STUDY_LIMITS,
  studyLimitsOf,
} from './dailyReview';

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
