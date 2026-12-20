import { LESSON_ITEM_KINDS, type LessonItemKind } from './enums';
import type { Lesson, LessonItem } from './types';

/** Itens que toda aula nova já traz: rota, videoaula, leitura e aula prática. */
export const DEFAULT_LESSON_ITEMS: LessonItemKind[] = ['route', 'video', 'reading', 'practice'];

export function newLesson(title: string, newId: () => string): Lesson {
  return {
    id: newId(),
    title: title.trim(),
    items: DEFAULT_LESSON_ITEMS.map((kind) => ({ id: newId(), kind, progress: 0 })),
  };
}

/** Progresso da aula: média dos itens (0 a 100). Sem itens, 0. */
export function lessonProgress(lesson: Pick<Lesson, 'items'>): number {
  if (lesson.items.length === 0) return 0;
  const total = lesson.items.reduce((sum, item) => sum + item.progress, 0);
  return Math.round(total / lesson.items.length);
}

/** Engajamento da disciplina: média das aulas, ou `null` sem aulas. */
export function lessonsEngagement(lessons: readonly Lesson[] | undefined): number | null {
  if (!lessons?.length) return null;
  const total = lessons.reduce((sum, lesson) => sum + lessonProgress(lesson), 0);
  return Math.round(total / lessons.length);
}

export interface ContinuePoint {
  lesson: Lesson;
  /** Posição da aula (1, 2, 3…). */
  number: number;
  item: LessonItem | undefined;
}

/** Onde você parou: a primeira aula incompleta e o primeiro item dela que falta. */
export function continuePoint(lessons: readonly Lesson[] | undefined): ContinuePoint | undefined {
  const index = (lessons ?? []).findIndex((lesson) => lessonProgress(lesson) < 100);
  const lesson = lessons?.[index];
  if (!lesson) return undefined;
  return { lesson, number: index + 1, item: lesson.items.find((item) => item.progress < 100) };
}

/** Tipos de item que a aula ainda não tem (para o "adicionar item"). */
export function missingItemKinds(lesson: Pick<Lesson, 'items'>): LessonItemKind[] {
  const used = new Set(lesson.items.map((item) => item.kind));
  return LESSON_ITEM_KINDS.filter((kind) => kind === 'other' || !used.has(kind));
}

/** Troca a aula de lugar com a vizinha. */
export function moveLesson(lessons: readonly Lesson[], id: string, direction: -1 | 1): Lesson[] {
  const next = [...lessons];
  const index = next.findIndex((lesson) => lesson.id === id);
  const target = index + direction;
  const current = next[index];
  const other = next[target];
  if (!current || !other) return next;
  next[index] = other;
  next[target] = current;
  return next;
}
