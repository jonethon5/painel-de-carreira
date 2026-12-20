export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export interface Page<T> {
  items: T[];
  /** Página atual, de 1 a `pages` (corrigida se passar do fim). */
  page: number;
  pages: number;
  total: number;
  /** Posição do primeiro e do último item mostrados, a partir de 1 (0 se vazio). */
  from: number;
  to: number;
}

/** Recorta a lista na página pedida, sem nunca sair dos limites. */
export function paginate<T>(items: readonly T[], page: number, size: number): Page<T> {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = (current - 1) * size;
  const slice = items.slice(start, start + size);
  return {
    items: slice,
    page: current,
    pages,
    total,
    from: total === 0 ? 0 : start + 1,
    to: start + slice.length,
  };
}
