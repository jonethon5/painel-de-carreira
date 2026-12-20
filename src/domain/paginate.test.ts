import { describe, expect, it } from 'vitest';
import { paginate } from './paginate';

const list = Array.from({ length: 60 }, (_, i) => i + 1);

describe('paginate', () => {
  it('recorta a página e informa a faixa', () => {
    const page = paginate(list, 2, 25);
    expect(page.items[0]).toBe(26);
    expect(page.items).toHaveLength(25);
    expect(page).toMatchObject({ page: 2, pages: 3, total: 60, from: 26, to: 50 });
  });

  it('a última página vem incompleta', () => {
    expect(paginate(list, 3, 25)).toMatchObject({ from: 51, to: 60 });
  });

  it('corrige página fora dos limites', () => {
    expect(paginate(list, 9, 25).page).toBe(3);
    expect(paginate(list, 0, 25).page).toBe(1);
    expect(paginate(list, Number.NaN, 25).page).toBe(1);
  });

  it('lista vazia tem uma página sem itens', () => {
    expect(paginate([], 1, 25)).toEqual({ items: [], page: 1, pages: 1, total: 0, from: 0, to: 0 });
  });
});
