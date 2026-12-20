import { describe, expect, it } from 'vitest';
import {
  continuePoint,
  lessonProgress,
  lessonsEngagement,
  missingItemKinds,
  moveLesson,
  newLesson,
} from './lessons';
import type { Lesson } from './types';

let seq = 0;
const id = () => `l-${++seq}`;

function lesson(title: string, progress: number[]): Lesson {
  const kinds = ['route', 'video', 'reading', 'practice'] as const;
  return {
    id: id(),
    title,
    items: progress.map((p, i) => ({ id: id(), kind: kinds[i] ?? 'other', progress: p })),
  };
}

describe('aulas', () => {
  it('aula nova vem com rota, videoaula, leitura e aula prática zeradas', () => {
    const created = newLesson('  Spring Framework ', id);
    expect(created.title).toBe('Spring Framework');
    expect(created.items.map((i) => [i.kind, i.progress])).toEqual([
      ['route', 0],
      ['video', 0],
      ['reading', 0],
      ['practice', 0],
    ]);
  });

  it('progresso da aula é a média dos itens; engajamento é a média das aulas', () => {
    const a = lesson('A', [100, 100, 100, 100]);
    const b = lesson('B', [100, 50, 0, 0]);
    expect(lessonProgress(b)).toBe(38);
    expect(lessonsEngagement([a, b])).toBe(69);
    expect(lessonsEngagement([])).toBeNull();
    expect(lessonProgress({ items: [] })).toBe(0);
  });

  it('continua da primeira aula incompleta, no primeiro item que falta', () => {
    const a = lesson('A', [100, 100]);
    const b = lesson('B', [100, 40, 0]);
    const point = continuePoint([a, b]);
    expect(point?.number).toBe(2);
    expect(point?.item?.kind).toBe('video');
    expect(continuePoint([a])).toBeUndefined();
  });

  it('só oferece os tipos que faltam (e "outro" sempre)', () => {
    expect(missingItemKinds(lesson('A', [0, 0]))).toEqual(['reading', 'practice', 'other']);
  });

  it('muda a ordem das aulas', () => {
    const a = lesson('A', []);
    const b = lesson('B', []);
    expect(moveLesson([a, b], b.id, -1).map((l) => l.title)).toEqual(['B', 'A']);
    expect(moveLesson([a, b], a.id, -1).map((l) => l.title)).toEqual(['A', 'B']);
  });
});
