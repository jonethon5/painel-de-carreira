import { dueTopics } from './learning';
import { reviewedOn } from './review';
import { dueTerms } from './terms';
import type { Settings, StudyLimits, Term, Topic } from './types';

/** Padrão: 5 termos novos por dia e até 5 revisões de termos e 5 de tópicos por dia. */
export const DEFAULT_STUDY_LIMITS: StudyLimits = {
  newTermsPerDay: 5,
  termReviewsPerDay: 5,
  topicReviewsPerDay: 5,
};

export const studyLimitsOf = (settings: Pick<Settings, 'studyLimits'>): StudyLimits => ({
  ...DEFAULT_STUDY_LIMITS,
  ...settings.studyLimits,
});

export interface DailyReview {
  /** O que entra na revisão de hoje, os mais atrasados primeiro. */
  topics: Topic[];
  terms: Term[];
  /** Vencidos que passaram do limite: ficam para amanhã (continuam na fila). */
  deferredTopics: number;
  deferredTerms: number;
  /** Já revisados hoje (contam no limite). */
  doneTopics: number;
  doneTerms: number;
}

/**
 * Revisão de hoje com os limites do dia. O que passa do limite não muda de data: continua
 * vencido e entra primeiro amanhã, porque a fila sempre começa pelos mais atrasados.
 * O que já foi revisado hoje conta no limite, então reabrir a página não traz mais itens.
 */
export function dailyReview(
  topics: readonly Topic[],
  terms: readonly Term[],
  today: string,
  limits: StudyLimits,
): DailyReview {
  const liveTopics = topics.filter((t) => !t.deletedAt);
  const liveTerms = terms.filter((t) => !t.deletedAt);
  const doneTopics = liveTopics.filter((t) => reviewedOn(t, today)).length;
  const doneTerms = liveTerms.filter((t) => reviewedOn(t, today)).length;
  const dueT = dueTopics([...liveTopics], today);
  const dueW = dueTerms(liveTerms, today);
  const topicSlots = Math.max(0, limits.topicReviewsPerDay - doneTopics);
  const termSlots = Math.max(0, limits.termReviewsPerDay - doneTerms);
  return {
    topics: dueT.slice(0, topicSlots),
    terms: dueW.slice(0, termSlots),
    deferredTopics: Math.max(0, dueT.length - topicSlots),
    deferredTerms: Math.max(0, dueW.length - termSlots),
    doneTopics,
    doneTerms,
  };
}

/** Quantos itens a revisão de hoje tem agora. */
export const dailyReviewCount = (review: DailyReview) => review.topics.length + review.terms.length;

export type ReviewItem = { kind: 'topic'; id: string } | { kind: 'term'; id: string };

/** Tópicos e termos de hoje numa fila só, pela data (os mais atrasados primeiro). */
export function dailyQueue(review: DailyReview): ReviewItem[] {
  const items = [
    ...review.topics.map((t) => ({ due: t.reviewDue ?? '', item: { kind: 'topic', id: t.id } })),
    ...review.terms.map((t) => ({ due: t.reviewDue ?? '', item: { kind: 'term', id: t.id } })),
  ] as { due: string; item: ReviewItem }[];
  // A ordenação é estável: no mesmo dia, tópicos antes dos termos.
  return items.sort((a, b) => a.due.localeCompare(b.due)).map(({ item }) => item);
}
