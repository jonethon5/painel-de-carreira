import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZES, type PageSize } from '../domain/paginate';

interface PaginationProps {
  page: number;
  pages: number;
  total: number;
  from: number;
  to: number;
  size: PageSize;
  onPage: (page: number) => void;
  onSize: (size: PageSize) => void;
  /** "tarefas", "candidaturas"… */
  noun: string;
}

/** Rodapé da lista: "26–50 de 60" com anterior/próxima e itens por página. */
export function Pagination({
  page,
  pages,
  total,
  from,
  to,
  size,
  onPage,
  onSize,
  noun,
}: PaginationProps) {
  // Lista curta: nem mostra o rodapé.
  if (total <= PAGE_SIZES[0]) return null;
  const go = (next: number) => {
    onPage(next);
    // Volta ao topo da lista para continuar lendo de cima.
    document.getElementById('conteudo')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };
  return (
    <nav className="pagination" aria-label={`Páginas de ${noun}`}>
      <span className="pagination-range" aria-live="polite">
        {from}–{to} de {total} {noun}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="icon-btn"
          aria-label="Página anterior"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <span className="pagination-page">
          Página {page} de {pages}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Próxima página"
          disabled={page >= pages}
          onClick={() => go(page + 1)}
        >
          <ChevronRight size={16} aria-hidden />
        </button>
      </div>
      <label className="pagination-size">
        <span>Por página</span>
        <select
          className="input"
          value={size}
          onChange={(e) => onSize(Number(e.target.value) as PageSize)}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
