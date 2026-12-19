import { ChevronRight, Menu as MenuIcon } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLayout } from '../app/layoutContext';

export interface Crumb {
  label: string;
  to?: string;
  icon?: ReactNode;
}

/** Barra superior da página: breadcrumb à esquerda, ações à direita. */
export function Topbar({ crumbs, actions }: { crumbs: Crumb[]; actions?: ReactNode }) {
  const { openSidebar } = useLayout();
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn menu-toggle"
        aria-label="Abrir menu"
        onClick={openSidebar}
      >
        <MenuIcon size={18} aria-hidden />
      </button>
      <nav className="crumbs" aria-label="Você está em">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <Fragment key={crumb.label}>
              {i > 0 && <ChevronRight size={13} aria-hidden />}
              {crumb.to && !last ? (
                <Link to={crumb.to} className={i < crumbs.length - 2 ? 'hide-mobile' : undefined}>
                  {crumb.icon}
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className={last ? 'current' : undefined}
                  aria-current={last ? 'page' : undefined}
                >
                  {crumb.icon}
                  {crumb.label}
                </span>
              )}
            </Fragment>
          );
        })}
      </nav>
      {actions && <div className="topbar-actions">{actions}</div>}
    </header>
  );
}
