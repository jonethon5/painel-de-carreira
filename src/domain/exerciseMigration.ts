import { splitExerciseNumber, statementTitle, topicExercises } from './exercises';
import type { BackupData, Exercise, Topic } from './types';

/** O tópico sem os exercícios guardados dentro dele (formato antigo). */
function withoutInnerExercises(topic: Topic): Topic {
  const { exercises: _exercises, exercise: _exercise, attempt: _attempt, ...rest } = topic;
  return { ...rest, solvedAlone: false };
}

const hasInnerExercises = (topic: Topic) =>
  topic.exercises !== undefined ||
  Boolean(topic.exercise?.trim() || topic.attempt?.trim() || topic.solvedAlone);

const cut = (text: string | undefined, max: number) => {
  const value = text?.trim();
  return value ? value.slice(0, max) : undefined;
};

interface Draft {
  exercise: Omit<Exercise, 'number' | 'title'>;
  parsedNumber?: number;
  name?: string;
}

export interface ExerciseMigration {
  /** Exercícios novos, tirados de dentro dos tópicos. */
  created: Exercise[];
  /** Tópicos que mudaram (ficaram sem a lista de exercícios). */
  topics: Topic[];
}

/**
 * Tira os exercícios de dentro dos tópicos e cria um exercício da trilha para cada um,
 * com o mesmo id e o tópico de origem como primeiro "Tópico usado".
 *
 * - O número vem do título ("Desafio 07: …" vira d07); sem número, ou repetido, ganha o
 *   próximo livre da trilha, na ordem dos tópicos.
 * - Id que já existe na lista de exercícios não é criado de novo: rodar duas vezes não duplica.
 * - Tópicos excluídos ficam como estão.
 */
export function migrateTopicExercises(
  topics: readonly Topic[],
  existing: readonly Exercise[],
): ExerciseMigration {
  const known = new Set(existing.map((e) => e.id));
  const used = new Map<string, Set<number>>();
  const usedIn = (trackId: string) => {
    let set = used.get(trackId);
    if (!set) {
      set = new Set();
      used.set(trackId, set);
    }
    return set;
  };
  for (const e of existing) if (!e.deletedAt) usedIn(e.trackId).add(e.number);

  const live = topics
    .filter((t) => !t.deletedAt && hasInnerExercises(t))
    .sort(
      (a, b) =>
        a.trackId.localeCompare(b.trackId) ||
        a.order - b.order ||
        a.createdAt.localeCompare(b.createdAt),
    );

  const drafts: Draft[] = [];
  const byId = new Map<string, Draft>();
  for (const topic of live) {
    for (const inner of topicExercises(topic)) {
      if (known.has(inner.id)) continue;
      const same = byId.get(inner.id);
      if (same) {
        if (!same.exercise.topicIds.includes(topic.id)) same.exercise.topicIds.push(topic.id);
        continue;
      }
      const split = inner.title?.trim() ? splitExerciseNumber(inner.title) : undefined;
      const draft: Draft = {
        parsedNumber: split?.number,
        name: split?.name || statementTitle(inner.statement),
        exercise: {
          id: inner.id,
          createdAt: inner.createdAt ?? topic.createdAt,
          updatedAt: inner.updatedAt ?? topic.updatedAt,
          ...(topic.isDemo ? { isDemo: true } : {}),
          trackId: topic.trackId,
          difficulty: inner.difficulty,
          statement: cut(inner.statement, 10000),
          solution: cut(inner.attempt, 20000),
          solvedBy: inner.solvedAlone ? 'alone' : inner.solvedWithHelp ? 'help' : undefined,
          notes: cut(inner.notes, 5000),
          topicIds: [topic.id],
        },
      };
      drafts.push(draft);
      byId.set(inner.id, draft);
    }
  }

  // Primeiro quem trouxe um número livre; depois os outros, em sequência.
  const numbers = new Map<Draft, number>();
  for (const draft of drafts) {
    const taken = usedIn(draft.exercise.trackId);
    if (draft.parsedNumber !== undefined && !taken.has(draft.parsedNumber)) {
      taken.add(draft.parsedNumber);
      numbers.set(draft, draft.parsedNumber);
    }
  }
  for (const draft of drafts) {
    if (numbers.has(draft)) continue;
    const taken = usedIn(draft.exercise.trackId);
    const next = Math.max(0, ...taken) + 1;
    taken.add(next);
    numbers.set(draft, next);
  }

  const created = drafts.map((draft): Exercise => {
    const number = numbers.get(draft) ?? 1;
    const fallback = `Exercício d${String(number).padStart(2, '0')}`;
    const clean = Object.fromEntries(
      Object.entries(draft.exercise).filter(([, v]) => v !== undefined),
    ) as Draft['exercise'];
    return { ...clean, number, title: cut(draft.name, 160) ?? fallback };
  });

  return { created, topics: live.map(withoutInnerExercises) };
}

/** Aplica a migração num backup (os antigos guardam os exercícios dentro dos tópicos). */
export function migrateBackupExercises(data: BackupData): BackupData {
  const { created, topics } = migrateTopicExercises(data.topics, data.exercises);
  if (created.length === 0 && topics.length === 0) return data;
  const changed = new Map(topics.map((t) => [t.id, t]));
  return {
    ...data,
    topics: data.topics.map((t) => changed.get(t.id) ?? t),
    exercises: [...data.exercises, ...created],
  };
}
