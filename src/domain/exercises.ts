import { EXERCISE_DIFFICULTIES, type ExerciseDifficulty } from './enums';
import type { EntityPatch, Topic, TopicExercise } from './types';

/** Id do exercício que ainda mora nos campos antigos do tópico. Fica o mesmo depois de migrar. */
export const legacyExerciseId = (topic: Pick<Topic, 'id'>) => `${topic.id}-1`;

/** Todos os exercícios do tópico, na ordem: o antigo (se houver) e depois a lista. */
export function topicExercises(
  topic: Pick<Topic, 'id' | 'exercise' | 'attempt' | 'solvedAlone' | 'exercises'>,
): TopicExercise[] {
  const list = topic.exercises ?? [];
  const legacyId = legacyExerciseId(topic);
  const hasLegacy = Boolean(topic.exercise?.trim() || topic.attempt?.trim() || topic.solvedAlone);
  if (!hasLegacy || list.some((e) => e.id === legacyId)) return list;
  return [
    {
      id: legacyId,
      statement: topic.exercise,
      attempt: topic.attempt,
      solvedAlone: topic.solvedAlone,
    },
    ...list,
  ];
}

/** Grava a lista inteira e esvazia os campos antigos. */
export function exercisesPatch(list: TopicExercise[]): EntityPatch<Topic> {
  return { exercises: list, exercise: undefined, attempt: undefined, solvedAlone: false };
}

export function newExercise(now: Date, fields: Partial<TopicExercise> = {}): TopicExercise {
  const at = now.toISOString();
  return { id: crypto.randomUUID(), solvedAlone: false, createdAt: at, updatedAt: at, ...fields };
}

/** Aplica mudanças num exercício. "Resolvi sem ajuda" e "com ajuda" não valem juntos. */
export function changeExercise(
  list: readonly TopicExercise[],
  id: string,
  changes: Partial<TopicExercise>,
  now: Date,
): TopicExercise[] {
  return list.map((exercise) => {
    if (exercise.id !== id) return exercise;
    const next = { ...exercise, ...changes, updatedAt: now.toISOString() };
    if (changes.solvedAlone) next.solvedWithHelp = false;
    if (changes.solvedWithHelp) next.solvedAlone = false;
    return next;
  });
}

export type ExerciseStatus = 'new' | 'trying' | 'help' | 'alone';

export const EXERCISE_STATUS_LABELS: Record<ExerciseStatus, string> = {
  new: 'Para fazer',
  trying: 'Em andamento',
  help: 'Resolvido com ajuda',
  alone: 'Resolvido sem ajuda',
};

export function exerciseStatus(exercise: TopicExercise): ExerciseStatus {
  if (exercise.solvedAlone) return 'alone';
  if (exercise.solvedWithHelp) return 'help';
  if (exercise.attempt?.trim()) return 'trying';
  return 'new';
}

/** Título para mostrar: o que você deu, a primeira linha do enunciado ou "Exercício N". */
export function exerciseTitle(exercise: TopicExercise, index: number): string {
  const own = exercise.title?.trim();
  if (own) return own;
  const firstLine = exercise.statement
    ?.split('\n')
    .map((line) => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean);
  if (firstLine) return firstLine.length > 80 ? `${firstLine.slice(0, 77)}…` : firstLine;
  return `Exercício ${index + 1}`;
}

export function exerciseStats(list: readonly TopicExercise[]) {
  const statuses = list.map(exerciseStatus);
  return {
    total: list.length,
    alone: statuses.filter((s) => s === 'alone').length,
    help: statuses.filter((s) => s === 'help').length,
    trying: statuses.filter((s) => s === 'trying').length,
    todo: statuses.filter((s) => s === 'new').length,
  };
}

/** Linhas de código escritas (sem contar as vazias). */
export const codeLines = (code: string | undefined) =>
  (code ?? '').split('\n').filter((line) => line.trim()).length;

const DIFFICULTY_WORDS: Record<string, ExerciseDifficulty> = {
  facil: 'easy',
  easy: 'easy',
  medio: 'medium',
  media: 'medium',
  medium: 'medium',
  intermediario: 'medium',
  dificil: 'hard',
  hard: 'hard',
  avancado: 'hard',
};

/**
 * Lê "Título:" e "Nível:" no começo de um enunciado colado (os pedidos prontos pedem esse
 * formato) e devolve o resto como enunciado.
 */
export function parsePastedExercise(text: string): {
  title?: string;
  difficulty?: ExerciseDifficulty;
  statement: string;
} {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let title: string | undefined;
  let difficulty: ExerciseDifficulty | undefined;
  let start = 0;
  for (; start < lines.length; start++) {
    const line = (lines[start] ?? '').replace(/[*_#]/g, '').trim();
    if (!line) continue;
    const titleMatch = /^t[ií]tulo\s*:\s*(.+)$/i.exec(line);
    const levelMatch = /^n[ií]vel\s*:\s*(.+)$/i.exec(line);
    if (titleMatch && !title) title = (titleMatch[1] ?? '').trim().slice(0, 160);
    else if (levelMatch && !difficulty) {
      const word = (levelMatch[1] ?? '')
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .match(/[a-z]+/)?.[0];
      difficulty = word ? DIFFICULTY_WORDS[word] : undefined;
    } else break;
  }
  return { title, difficulty, statement: lines.slice(start).join('\n').trim() };
}

export const isDifficulty = (value: string): value is ExerciseDifficulty =>
  (EXERCISE_DIFFICULTIES as readonly string[]).includes(value);
