import { reachedInterview, wasApplied } from './applications';
import { addDaysToLocalDate, daysBetween, toLocalDate, weekStart } from './dates';
import type { CloseReason } from './enums';
import type { Application, Gap, Mistake, Task, Topic } from './types';

// ---------- Candidaturas paradas ----------

/** Dias sem movimento para uma candidatura em andamento pedir cobrança de retorno. */
export const STALE_DAYS = 10;

function instantToLocalDate(instant: string): string {
  return toLocalDate(new Date(instant));
}

/** Último dia em que algo aconteceu: envio, mudança de status ou cobrança de retorno. */
export function lastActivityDate(
  app: Pick<Application, 'appliedDate' | 'statusHistory' | 'lastFollowUpAt'>,
): string | undefined {
  const dates = [
    app.appliedDate,
    app.statusHistory.at(-1) && instantToLocalDate(app.statusHistory.at(-1)!.at),
    app.lastFollowUpAt && instantToLocalDate(app.lastFollowUpAt),
  ].filter((d): d is string => Boolean(d));
  return dates.sort().at(-1);
}

export interface StaleApplication {
  app: Application;
  /** Dias desde o último movimento. */
  idleDays: number;
}

/** Candidaturas enviadas ou em entrevista sem movimento há `days` dias ou mais. */
export function staleApplications(
  applications: Application[],
  today: string,
  days = STALE_DAYS,
): StaleApplication[] {
  const result: StaleApplication[] = [];
  for (const app of applications) {
    if (app.status !== 'applied' && app.status !== 'interview') continue;
    const last = lastActivityDate(app);
    if (!last) continue;
    const idleDays = daysBetween(last, today);
    if (idleDays >= days) result.push({ app, idleDays });
  }
  return result.sort((a, b) => b.idleDays - a.idleDays);
}

// ---------- O que dá resultado ----------

export type ResultDimension = 'source' | 'resume' | 'type';

export interface ResultRow {
  /** Valor do agrupamento: fonte, tipo ou id do currículo ('' = sem currículo). */
  key: string;
  sent: number;
  /** Chegaram a teste ou entrevista. */
  positive: number;
  /** Encerradas com recusa (recusado, exige experiência, exige formação). */
  negative: number;
  /** Encerradas sem resposta. */
  noResponse: number;
  /** Enviadas ainda em andamento que não chegaram a teste/entrevista. */
  waiting: number;
  /** Percentual das enviadas que chegaram a teste/entrevista. */
  rate: number;
}

/** Motivos de encerramento que contam como resposta negativa da empresa. */
export const NEGATIVE_REASONS: readonly CloseReason[] = [
  'rejected',
  'more_experience',
  'graduation_required',
  'bachelor_required',
];

function dimensionKey(app: Application, dimension: ResultDimension): string {
  if (dimension === 'source') return app.source;
  if (dimension === 'type') return app.type;
  return app.resumeId ?? '';
}

/** Resultados das candidaturas enviadas, agrupados por fonte, currículo ou tipo de vaga. */
export function resultsBy(applications: Application[], dimension: ResultDimension): ResultRow[] {
  const rows = new Map<string, ResultRow>();
  for (const app of applications) {
    if (!wasApplied(app)) continue;
    const key = dimensionKey(app, dimension);
    const row = rows.get(key) ?? {
      key,
      sent: 0,
      positive: 0,
      negative: 0,
      noResponse: 0,
      waiting: 0,
      rate: 0,
    };
    row.sent += 1;
    if (reachedInterview(app)) row.positive += 1;
    else if (app.status !== 'closed') row.waiting += 1;
    if (app.status === 'closed' && app.closeReason) {
      if (NEGATIVE_REASONS.includes(app.closeReason)) row.negative += 1;
      if (app.closeReason === 'no_response') row.noResponse += 1;
    }
    rows.set(key, row);
  }
  return [...rows.values()]
    .map((row) => ({ ...row, rate: Math.round((row.positive / row.sent) * 100) }))
    .sort((a, b) => b.sent - a.sent || b.rate - a.rate || a.key.localeCompare(b.key));
}

// ---------- Por que encerram ----------

export interface ReasonCount {
  reason: CloseReason;
  count: number;
  percent: number;
}

export function closeReasonBreakdown(applications: Application[]): ReasonCount[] {
  const counts = new Map<CloseReason, number>();
  for (const app of applications) {
    if (app.status !== 'closed' || !app.closeReason) continue;
    counts.set(app.closeReason, (counts.get(app.closeReason) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  return [...counts.entries()]
    .map(([reason, count]) => ({ reason, count, percent: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count);
}

// ---------- O que estudar agora ----------

export interface StudyRecommendation {
  kind: 'topic' | 'gap';
  /** Tópico ou lacuna. */
  id: string;
  title: string;
  trackId?: string;
  reasons: string[];
  score: number;
}

function days(n: number): string {
  return n === 1 ? '1 dia' : `${n} dias`;
}

/**
 * Sugestões pelas suas dificuldades, sem IA: revisões em que você não conseguiu explicar,
 * revisões atrasadas, tópicos com erros no diário e lacunas abertas.
 * As revisões que vencem hoje ficam de fora: já estão na Revisão de hoje.
 */
export function studyRecommendations(
  {
    topics,
    mistakes,
    gaps,
    today,
  }: { topics: Topic[]; mistakes: Mistake[]; gaps: Gap[]; today: string },
  limit = 6,
): StudyRecommendation[] {
  const byTopic = new Map<string, StudyRecommendation>();
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const add = (topic: Topic, reason: string, score: number) => {
    const item = byTopic.get(topic.id) ?? {
      kind: 'topic' as const,
      id: topic.id,
      title: topic.title,
      trackId: topic.trackId,
      reasons: [],
      score: 0,
    };
    item.reasons.push(reason);
    item.score += score;
    byTopic.set(topic.id, item);
  };

  for (const topic of topics) {
    if (topic.lastReviewedAt && topic.reviewStep === 0) {
      add(topic, 'não conseguiu explicar na última revisão', 60);
    }
    if (topic.status !== 'mastered' && topic.reviewDue && topic.reviewDue < today) {
      const late = daysBetween(topic.reviewDue, today);
      add(topic, `revisão atrasada há ${days(late)}`, 40 + late);
    }
  }

  const mistakesByTopic = new Map<string, number>();
  for (const mistake of mistakes) {
    if (mistake.topicId && topicById.has(mistake.topicId)) {
      mistakesByTopic.set(mistake.topicId, (mistakesByTopic.get(mistake.topicId) ?? 0) + 1);
    }
  }
  for (const [topicId, count] of mistakesByTopic) {
    const topic = topicById.get(topicId)!;
    if (count < 2 && topic.status === 'mastered') continue;
    add(topic, count === 1 ? '1 erro no diário' : `${count} erros no diário`, 15 * count);
  }

  const items = [...byTopic.values()];
  for (const gap of gaps) {
    if (gap.resolvedAt || (gap.topicId && byTopic.has(gap.topicId))) continue;
    const age = daysBetween(instantToLocalDate(gap.createdAt), today);
    items.push({
      kind: 'gap',
      id: gap.id,
      title: gap.title,
      trackId: gap.trackId,
      reasons: [age >= 1 ? `lacuna aberta há ${days(age)}` : 'lacuna aberta'],
      score: 10 + Math.min(age, 30),
    });
  }

  return items.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}

// ---------- Atividade ----------

export interface ActivityDay {
  date: string;
  applications: number;
  tasks: number;
  reviews: number;
  mistakes: number;
  total: number;
}

/** Intensidade de 0 a 4 para colorir o quadriculado. */
export function activityLevel(total: number): 0 | 1 | 2 | 3 | 4 {
  if (total === 0) return 0;
  if (total <= 2) return 1;
  if (total <= 5) return 2;
  if (total <= 9) return 3;
  return 4;
}

export interface ActivityCalendar {
  /** Uma coluna por semana (segunda a domingo), da mais antiga à atual. */
  weeks: ActivityDay[][];
  activeDays: number;
}

/**
 * Atividade por dia nas últimas `weeks` semanas: candidaturas enviadas, tarefas concluídas,
 * revisões feitas e erros anotados. Da revisão só se guarda a última de cada tópico.
 */
export function activityCalendar(
  {
    applications,
    tasks,
    topics,
    mistakes,
    today,
  }: {
    applications: Application[];
    tasks: Task[];
    topics: Topic[];
    mistakes: Mistake[];
    today: string;
  },
  weeks = 52,
): ActivityCalendar {
  const start = addDaysToLocalDate(weekStart(today), -(weeks - 1) * 7);
  const byDate = new Map<string, ActivityDay>();
  const bump = (
    date: string | undefined,
    field: 'applications' | 'tasks' | 'reviews' | 'mistakes',
  ) => {
    if (!date || date < start || date > today) return;
    const day = byDate.get(date) ?? {
      date,
      applications: 0,
      tasks: 0,
      reviews: 0,
      mistakes: 0,
      total: 0,
    };
    day[field] += 1;
    day.total += 1;
    byDate.set(date, day);
  };

  for (const app of applications) bump(app.appliedDate, 'applications');
  for (const task of tasks) {
    if (task.status === 'done' && task.completedAt) {
      bump(instantToLocalDate(task.completedAt), 'tasks');
    }
  }
  for (const topic of topics) {
    if (topic.lastReviewedAt) bump(instantToLocalDate(topic.lastReviewedAt), 'reviews');
  }
  for (const mistake of mistakes) bump(mistake.date, 'mistakes');

  const columns: ActivityDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const column: ActivityDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDaysToLocalDate(start, w * 7 + d);
      column.push(
        byDate.get(date) ?? { date, applications: 0, tasks: 0, reviews: 0, mistakes: 0, total: 0 },
      );
    }
    columns.push(column);
  }
  return { weeks: columns, activeDays: byDate.size };
}
