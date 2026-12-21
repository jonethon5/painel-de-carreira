import { EXERCISE_DIFFICULTIES, type ExerciseDifficulty } from './enums';
import type { Exercise, NewEntity, Topic, TopicExercise } from './types';

/** Id do exercício que ainda mora nos campos antigos do tópico. Fica o mesmo depois de migrar. */
export const legacyExerciseId = (topic: Pick<Topic, 'id'>) => `${topic.id}-1`;

/**
 * Exercícios guardados dentro do tópico (formato antigo), na ordem: o dos campos antigos
 * (se houver) e depois a lista. Usado só para migrar.
 */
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

/** Número do exercício com dois dígitos: 1 → "01", 123 → "123". */
export const exerciseCode = (exercise: Pick<Exercise, 'number'>) =>
  String(exercise.number).padStart(2, '0');

/** Próximo número livre na trilha. */
export function nextExerciseNumber(exercises: readonly Exercise[], trackId: string): number {
  return (
    exercises.reduce((max, e) => (e.trackId === trackId ? Math.max(max, e.number) : max), 0) + 1
  );
}

/** Exercícios da trilha, por número. */
export function trackExercises(exercises: readonly Exercise[], trackId: string): Exercise[] {
  return exercises
    .filter((e) => e.trackId === trackId)
    .sort((a, b) => a.number - b.number || a.createdAt.localeCompare(b.createdAt));
}

/** Exercícios que usaram o tópico, por número. */
export function topicExerciseList(exercises: readonly Exercise[], topicId: string): Exercise[] {
  return exercises
    .filter((e) => e.topicIds.includes(topicId))
    .sort((a, b) => a.number - b.number || a.createdAt.localeCompare(b.createdAt));
}

/** Exercício novo, só com o que o cadastro rápido pede. */
export function newTrackExercise(
  trackId: string,
  number: number,
  fields: {
    title: string;
    difficulty?: ExerciseDifficulty;
    statement?: string;
    topicIds?: string[];
  },
): NewEntity<Exercise> {
  return {
    trackId,
    number,
    title: fields.title.trim(),
    difficulty: fields.difficulty,
    statement: fields.statement?.trim() || undefined,
    topicIds: fields.topicIds ?? [],
  };
}

/** Liga um tópico ao exercício (sem repetir). */
export const withTopic = (topicIds: readonly string[], topicId: string): string[] =>
  topicIds.includes(topicId) ? [...topicIds] : [...topicIds, topicId];

export const withoutTopic = (topicIds: readonly string[], topicId: string): string[] =>
  topicIds.filter((id) => id !== topicId);

export type ExerciseStatus = 'new' | 'trying' | 'help' | 'alone';

export const EXERCISE_STATUS_LABELS: Record<ExerciseStatus, string> = {
  new: 'Para fazer',
  trying: 'Em andamento',
  help: 'Resolvido com ajuda',
  alone: 'Resolvido sozinho',
};

export function exerciseStatus(exercise: Pick<Exercise, 'solvedBy' | 'solution'>): ExerciseStatus {
  if (exercise.solvedBy === 'alone') return 'alone';
  if (exercise.solvedBy === 'help') return 'help';
  if (exercise.solution?.trim()) return 'trying';
  return 'new';
}

export function exerciseStats(list: readonly Pick<Exercise, 'solvedBy' | 'solution'>[]) {
  const statuses = list.map(exerciseStatus);
  return {
    total: list.length,
    alone: statuses.filter((s) => s === 'alone').length,
    help: statuses.filter((s) => s === 'help').length,
    trying: statuses.filter((s) => s === 'trying').length,
    todo: statuses.filter((s) => s === 'new').length,
  };
}

/** Primeira linha com texto do enunciado, sem marcações, para servir de título. */
export function statementTitle(statement: string | undefined): string | undefined {
  const firstLine = statement
    ?.split('\n')
    .map((line) => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean);
  if (!firstLine) return undefined;
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}…` : firstLine;
}

/** Linhas de código escritas (sem contar as vazias). */
export const codeLines = (code: string | undefined) =>
  (code ?? '').split('\n').filter((line) => line.trim()).length;

const NUMBERED_TITLE =
  /^\s*(?:desafio|exerc[ií]cio|ex|d)\s*(?:n[º°o]\.?|#)?\s*0*(\d{1,4})\b\s*(?:[:.)\-–—]\s*)?/i;

/**
 * Separa o número do título: "Desafio 07: Soma de pares" → 7 e "Soma de pares".
 * Sem número no começo, o título fica inteiro.
 */
export function splitExerciseNumber(title: string): { number?: number; name: string } {
  const match = NUMBERED_TITLE.exec(title);
  const number = match ? Number(match[1]) : NaN;
  if (!match || !(number >= 1)) return { name: title.trim() };
  return { number, name: title.slice(match[0].length).trim() };
}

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
 * Lê "Título:" e "Nível:" (ou "Dificuldade:") no começo de um enunciado colado (os pedidos
 * prontos pedem esse formato) e devolve o resto como enunciado.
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
    const levelMatch = /^(?:n[ií]vel|dificuldade)\s*:\s*(.+)$/i.exec(line);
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
