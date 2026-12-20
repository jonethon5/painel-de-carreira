import { useState } from 'react';
import { PAGE_SIZES, paginate, type PageSize } from '../domain/paginate';

const STORAGE_KEY = 'painel-itens-por-pagina';

function readSize(): PageSize {
  const value = Number(localStorage.getItem(STORAGE_KEY));
  return (PAGE_SIZES as readonly number[]).includes(value) ? (value as PageSize) : PAGE_SIZES[0];
}

/**
 * Paginação de uma lista. Volta para a página 1 quando `resetKey` muda
 * (filtros, busca, ordenação), mas não quando um item some ou entra.
 */
export function usePagination<T>(items: readonly T[], resetKey = '') {
  const [page, setPage] = useState(1);
  const [size, setSizeState] = useState<PageSize>(readSize);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setPage(1);
  }
  const current = paginate(items, page, size);
  const setSize = (next: PageSize) => {
    setSizeState(next);
    setPage(1);
    localStorage.setItem(STORAGE_KEY, String(next));
  };
  return { ...current, size, setPage, setSize };
}
