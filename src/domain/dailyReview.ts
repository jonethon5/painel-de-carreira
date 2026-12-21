import { addDaysToLocalDate } from './dates';
import { dueTopics, orderedTracks } from './learning';
import { reviewedOn } from './review';
import { dueTerms } from './terms';
import type { Settings, StudyLimits, Term, Topic, Track } from './types';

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

/** Atraso (em dias) a partir do qual uma trilha sem cota ganha uma vaga no dia. */
export const LATE_GUARANTEE_DAYS = 3;

/** A conta do dia de uma trilha. */
export interface TrackShare {
  trackId: string;
  /** Parte do limite que coube à trilha pelos pesos (antes de passar sobras adiante). */
  quota: number;
  /** Tópicos dela na revisão de hoje, contando os já revisados hoje. */
  count: number;
  /** Vencidos dela que ficaram para amanhã. */
  deferred: number;
}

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
  /** Como o limite de tópicos se dividiu entre as trilhas, na ordem delas. */
  byTrack: TrackShare[];
}

/**
 * Divide o limite entre N trilhas com pesos N, N-1, …, 1 (a primeira recebe mais). Arredonda
 * pelo maior resto, com empate para a trilha de cima, então a soma é exatamente o limite.
 */
export function weightedQuotas(count: number, limit: number): number[] {
  if (count <= 0) return [];
  const total = (count * (count + 1)) / 2;
  const parts = Array.from({ length: count }, (_, i) => limit * (count - i));
  const quotas = parts.map((part) => Math.floor(part / total));
  let rest = limit - quotas.reduce((sum, q) => sum + q, 0);
  const byRemainder = parts
    .map((part, i) => ({ i, remainder: part % total }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  for (const { i } of byRemainder) {
    if (rest <= 0) break;
    quotas[i] = (quotas[i] ?? 0) + 1;
    rest -= 1;
  }
  return quotas;
}

interface DayItem {
  topic: Topic;
  /** Data em que estava marcado no começo do dia. */
  due: string;
  done: boolean;
}

/** Tópicos do dia de uma trilha: os vencidos e os já revisados hoje. */
interface DayGroup {
  trackId: string;
  items: DayItem[];
  /** Tem tópico com mais de 3 dias de atraso. */
  late: boolean;
}

/**
 * Tópicos do dia agrupados por trilha, na ordem das trilhas (as sem nada para revisar ficam
 * de fora). Os já revisados hoje continuam no grupo com a data que tinham, para a conta do
 * dia não mudar enquanto você revisa.
 */
function dayGroups(
  topics: readonly Topic[],
  tracks: readonly Pick<Track, 'id' | 'order' | 'createdAt'>[],
  today: string,
): DayGroup[] {
  const lateBefore = addDaysToLocalDate(today, -LATE_GUARANTEE_DAYS);
  const items: DayItem[] = [
    ...dueTopics([...topics], today).map((topic) => ({
      topic,
      due: topic.reviewDue ?? today,
      done: false,
    })),
    ...topics
      .filter((t) => reviewedOn(t, today))
      .map((topic) => ({ topic, due: topic.reviewLog?.at(-1)?.from ?? today, done: true })),
  ];
  const position = new Map(orderedTracks(tracks).map((t, i) => [t.id, i]));
  const ids = [...new Set(items.map((item) => item.topic.trackId))].sort(
    (a, b) => (position.get(a) ?? Infinity) - (position.get(b) ?? Infinity) || a.localeCompare(b),
  );
  return ids.map((trackId) => {
    const own = items
      .filter((item) => item.topic.trackId === trackId)
      .sort((a, b) => a.due.localeCompare(b.due) || a.topic.order - b.topic.order);
    return { trackId, items: own, late: own.some((item) => item.due < lateBefore) };
  });
}

/**
 * Quantos tópicos cada trilha leva hoje:
 * 1. cotas pelos pesos (N…1) entre as trilhas com algo para revisar;
 * 2. garantia mínima: trilha com cota 0 e tópico com mais de 3 dias de atraso ganha 1 vaga,
 *    tirada da trilha com a maior cota (no empate, da de baixo);
 * 3. vaga que sobra numa trilha passa para a seguinte na ordem, e depois para as outras.
 */
function allocate(groups: readonly DayGroup[], limit: number) {
  const quotas = weightedQuotas(groups.length, limit);
  const guaranteed = groups.map(() => false);
  groups.forEach((group, i) => {
    if (quotas[i] !== 0 || !group.late) return;
    let donor = -1;
    quotas.forEach((q, j) => {
      const free = q - (guaranteed[j] ? 1 : 0);
      const keeps = q === 1 && groups[j]?.late; // não tira a única vaga de quem está atrasado
      if (free > 0 && !keeps && (donor < 0 || q >= (quotas[donor] ?? 0))) donor = j;
    });
    if (donor < 0) return;
    quotas[donor] = (quotas[donor] ?? 0) - 1;
    quotas[i] = 1;
    guaranteed[i] = true;
  });
  const demand = groups.map((group) => group.items.length);
  const take = quotas.map((q, i) => Math.min(q, demand[i] ?? 0));
  groups.forEach((_, i) => {
    let spare = Math.max(0, (quotas[i] ?? 0) - (take[i] ?? 0));
    for (let k = 1; k < groups.length && spare > 0; k += 1) {
      const j = (i + k) % groups.length;
      const add = Math.min(spare, (demand[j] ?? 0) - (take[j] ?? 0));
      if (add <= 0) continue;
      take[j] = (take[j] ?? 0) + add;
      spare -= add;
    }
  });
  return { quotas, take };
}

/**
 * Revisão de hoje com os limites do dia. O limite de tópicos se divide entre as trilhas pela
 * ordem delas (ver `allocate`). O que passa do limite não muda de data: continua vencido e
 * entra primeiro amanhã, porque cada trilha sempre começa pelos mais atrasados.
 * O que já foi revisado hoje conta no limite, então reabrir a página não traz mais itens.
 */
export function dailyReview(
  topics: readonly Topic[],
  terms: readonly Term[],
  today: string,
  limits: StudyLimits,
  tracks: readonly Pick<Track, 'id' | 'order' | 'createdAt'>[] = [],
): DailyReview {
  const liveTopics = topics.filter((t) => !t.deletedAt);
  const liveTerms = terms.filter((t) => !t.deletedAt);
  const doneTopics = liveTopics.filter((t) => reviewedOn(t, today)).length;
  const doneTerms = liveTerms.filter((t) => reviewedOn(t, today)).length;

  const groups = dayGroups(liveTopics, tracks, today);
  const { quotas, take } = allocate(groups, limits.topicReviewsPerDay);
  const chosen: DayItem[] = [];
  const byTrack = groups.map((group, i): TrackShare => {
    const done = group.items.filter((item) => item.done).length;
    const pending = group.items.filter((item) => !item.done);
    const picked = pending.slice(0, Math.max(0, (take[i] ?? 0) - done));
    chosen.push(...picked);
    return {
      trackId: group.trackId,
      quota: quotas[i] ?? 0,
      count: done + picked.length,
      deferred: pending.length - picked.length,
    };
  });

  const dueW = dueTerms(liveTerms, today);
  const termSlots = Math.max(0, limits.termReviewsPerDay - doneTerms);
  return {
    topics: chosen
      .sort((a, b) => a.due.localeCompare(b.due) || a.topic.order - b.topic.order)
      .map((item) => item.topic),
    terms: dueW.slice(0, termSlots),
    deferredTopics: byTrack.reduce((sum, share) => sum + share.deferred, 0),
    deferredTerms: Math.max(0, dueW.length - termSlots),
    doneTopics,
    doneTerms,
    byTrack,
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
