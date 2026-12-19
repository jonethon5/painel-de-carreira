import { Briefcase, CalendarDays, Gauge, ListChecks, Settings } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Painel', icon: Gauge, end: true },
  { to: '/candidaturas', label: 'Candidaturas', icon: Briefcase },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/calendario', label: 'Calendário', icon: CalendarDays },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

export function Layout() {
  return (
    <div className="app">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topbar">
        <span className="topbar-brand">Painel de Carreira</span>
        <nav aria-label="Principal">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              <Icon size={16} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="conteudo" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="Principal">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={22} strokeWidth={1.9} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
