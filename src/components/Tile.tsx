import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface TileProps {
  to?: string;
  icon: ReactNode;
  value: ReactNode;
  label: string;
  highlight?: boolean;
  /** Conteúdo extra embaixo do rótulo (barra de meta etc.). */
  children?: ReactNode;
}

/** Indicador numérico do topo das páginas; vira link quando tem `to`. */
export function Tile({ to, icon, value, label, highlight = false, children }: TileProps) {
  const content = (
    <>
      {icon}
      <span className="tile-value">{value}</span>
      <span className="tile-label">{label}</span>
      {children}
    </>
  );
  return to ? (
    <Link to={to} className="tile" data-highlight={highlight || undefined}>
      {content}
    </Link>
  ) : (
    <div className="tile" data-highlight={highlight || undefined}>
      {content}
    </div>
  );
}
