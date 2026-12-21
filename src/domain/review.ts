import { addDaysToLocalDate, toLocalDate } from './dates';
import type { ReviewGrade } from './enums';
import { MAX_REVIEW_LOG, REVIEW_STEPS } from './schemas';
import type { EntityPatch, NewEntity, ReviewLogEntry, Task, Topic, Track } from './types';

/**
 * Revisão espaçada do tópico, no estilo do Anki. `reviewStep` é a posição do intervalo
 * atual em REVIEW_STEPS (1, 3, 7, 21, 45 e 90 dias). Depois do último, ele se repete.
 */
const LAST_STEP = REVIEW_STEPS.length - 1;

const clampStep = (step: number) => Math.min(Math.max(0, Math.floor(step) || 0), LAST_STEP);

/** Dias do intervalo numa posição da sequência. */
export const stepDays = (step: number): number => REVIEW_STEPS[clampStep(step)] ?? 1;

/**
 * Próxima posição pela nota:
 * - Errei: volta ao início (1 dia);
 * - Difícil: repete o intervalo atual;
 * - Bom: avança um passo;
 * - Fácil: pula um passo.
 */
export function nextReviewStep(step: number, grade: ReviewGrade): number {
  const current = clampStep(step);
  switch (grade) {
    case 'again':
      return 0;
    case 'hard':
      return current;
    case 'good':
      return clampStep(current + 1);
    case 'easy':
      return clampStep(current + 2);
  }
}

/** Para quando fica a próxima revisão com esta nota. */
export function reviewSchedule(
  item: { reviewStep: number },
  grade: ReviewGrade,
  today: string,
): { step: number; days: number; due: string } {
  const step = nextReviewStep(item.reviewStep, grade);
  const days = stepDays(step);
  return { step, days, due: addDaysToLocalDate(today, days) };
}

/** O que tópicos e termos têm em comum na revisão. */
interface Reviewable {
  reviewStep: number;
  reviewDue?: string;
  reviewLog?: ReviewLogEntry[];
}

/** Nova data, nova posição e uma linha no histórico (vale para tópico e termo). */
export function reviewPatch(item: Reviewable, grade: ReviewGrade, today: string, now: Date) {
  const { step, days, due } = reviewSchedule(item, grade, today);
  const at = now.toISOString();
  return {
    reviewStep: step,
    reviewDue: due,
    lastReviewedAt: at,
    reviewLog: [
      ...(item.reviewLog ?? []),
      { at, grade, days, due, ...(item.reviewDue ? { from: item.reviewDue } : {}) },
    ].slice(-MAX_REVIEW_LOG),
  };
}

/** Já teve uma revisão (com nota) hoje? Conta para o limite do dia. */
export function reviewedOn(item: Pick<Reviewable, 'reviewLog'>, today: string): boolean {
  const last = item.reviewLog?.at(-1);
  return last !== undefined && toLocalDate(new Date(last.at)) === today;
}

/**
 * Resultado da revisão de um tópico. Errar um tópico Dominado (revisado à mão) volta ele
 * para Praticando.
 */
export function reviewOutcome(
  topic: Topic,
  grade: ReviewGrade,
  today: string,
  now: Date,
): EntityPatch<Topic> {
  return {
    ...reviewPatch(topic, grade, today, now),
    ...(grade === 'again' && topic.status === 'mastered'
      ? { status: 'practicing' as const, masteredAt: undefined }
      : {}),
  };
}

/** Tópico na fila de revisões: tem data marcada e não está Dominado. */
export const inReview = (topic: Pick<Topic, 'reviewDue' | 'status' | 'deletedAt'>) =>
  Boolean(topic.reviewDue) && topic.status !== 'mastered' && !topic.deletedAt;

/**
 * Marca a primeira revisão para `date`. Se já houver uma antes (ou no mesmo dia), fica a
 * mais próxima. Tópico Dominado não precisa de revisão. `null` = nada muda.
 */
export function firstReviewPatch(
  topic: Pick<Topic, 'reviewDue' | 'reviewStep' | 'status'>,
  date: string,
): EntityPatch<Topic> | null {
  if (topic.status === 'mastered') return null;
  if (topic.reviewDue && topic.reviewDue <= date) return null;
  return { reviewDue: date, reviewStep: topic.reviewDue ? topic.reviewStep : 0 };
}

export const reviewTaskTitle = (topic: Pick<Topic, 'title'>) => `Revisar: ${topic.title}`;

/** Tarefa de revisão ligada ao tópico (as de "Revisar depois" não têm tópico). */
export const isTopicReviewTask = (task: Pick<Task, 'category' | 'topicId' | 'deletedAt'>) =>
  task.category === 'review' && Boolean(task.topicId) && !task.deletedAt;

export interface ReviewTaskPlan {
  create: NewEntity<Task>[];
  update: { id: string; patch: EntityPatch<Task> }[];
  /** Tarefas abertas que não valem mais (tópico excluído, Dominado ou sem revisão). */
  remove: string[];
}

/**
 * O que fazer em Tarefas para cada tópico com revisão marcada ter uma tarefa
 * "Revisar: <tópico>" (categoria Revisão, sem repetir toda semana) na data da revisão.
 * Uma tarefa já concluída para a mesma data conta como feita: não é recriada.
 */
export function reviewTaskPlan(
  topics: readonly Topic[],
  tasks: readonly Task[],
  tracks: readonly Pick<Track, 'id' | 'name'>[],
): ReviewTaskPlan {
  const plan: ReviewTaskPlan = { create: [], update: [], remove: [] };
  const byTopic = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!isTopicReviewTask(task) || !task.topicId) continue;
    byTopic.set(task.topicId, [...(byTopic.get(task.topicId) ?? []), task]);
  }
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));
  const live = new Map(topics.filter((t) => !t.deletedAt).map((t) => [t.id, t]));

  for (const [topicId, own] of byTopic) {
    const topic = live.get(topicId);
    const open = own
      .filter((t) => t.status !== 'done')
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
    if (!topic || !inReview(topic)) {
      plan.remove.push(...open.map((t) => t.id));
      continue;
    }
    const [first, ...extra] = open;
    plan.remove.push(...extra.map((t) => t.id));
    if (first) {
      if (first.dueDate !== topic.reviewDue || first.recurrence !== 'none') {
        plan.update.push({
          id: first.id,
          patch: { dueDate: topic.reviewDue, recurrence: 'none' },
        });
      }
    }
  }

  for (const topic of live.values()) {
    if (!inReview(topic)) continue;
    const own = byTopic.get(topic.id) ?? [];
    const covered = own.some((t) => t.status !== 'done' || t.dueDate === topic.reviewDue);
    if (covered) continue;
    const track = trackName.get(topic.trackId);
    plan.create.push({
      title: reviewTaskTitle(topic),
      category: 'review',
      status: 'todo',
      dueDate: topic.reviewDue,
      tags: track ? [track.slice(0, 40)] : [],
      recurrence: 'none',
      topicId: topic.id,
      ...(topic.isDemo ? { isDemo: true } : {}),
    });
  }
  return plan;
}

/** Aplica o plano numa lista de tarefas (migração do banco e importação de backup). */
export function withReviewTasks(
  data: { topics: readonly Topic[]; tasks: readonly Task[]; tracks: readonly Track[] },
  now: Date,
  newId: () => string,
): Task[] {
  const plan = reviewTaskPlan(data.topics, data.tasks, data.tracks);
  if (plan.create.length + plan.update.length + plan.remove.length === 0) return [...data.tasks];
  const at = now.toISOString();
  const patches = new Map(plan.update.map((u) => [u.id, u.patch]));
  const removed = new Set(plan.remove);
  const kept = data.tasks.map((task): Task => {
    if (removed.has(task.id)) return { ...task, deletedAt: at, updatedAt: at };
    const patch = patches.get(task.id);
    return patch ? { ...task, ...patch, updatedAt: at } : task;
  });
  const created = plan.create.map((fields): Task => ({
    ...fields,
    id: newId(),
    createdAt: at,
    updatedAt: at,
  }));
  return [...kept, ...created];
}
