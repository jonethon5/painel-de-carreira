import {
  Briefcase,
  CalendarDays,
  ChevronRight,
  FolderGit2,
  GraduationCap,
  HardDrive,
  Home,
  ListChecks,
  Monitor,
  Moon,
  School,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AlertsSummary } from '../features/alerts/AlertsSummary';
import { useDeadlineNotifications } from '../features/alerts/useDeadlineNotifications';
import { BackupBanner } from '../features/backup/BackupBanner';
import { CommandPalette } from '../features/search/CommandPalette';
import { useData } from './contexts';
import { LayoutContext } from './layoutContext';
import { getThemePreference, setThemePreference, type ThemePreference } from './theme';
import { useToday } from './useNow';
import { collectAlerts } from '../domain/alerts';
import { isActiveDiscipline, isPending, sortDisciplines } from '../domain/college';
import { dailyReview, dailyReviewCount, studyLimitsOf } from '../domain/dailyReview';
import { isProjectStale, projectStaleDaysOf } from '../domain/projects';
import { useTermAutoRelease } from '../features/learning/useTermActions';

interface SubItem {
  label: string;
  to: string;
  badge?: number;
}

interface NavEntry {
  label: string;
  to: string;
  icon: LucideIcon;
  badge?: number;
  alert?: number;
  /** Texto do alerta para leitores de tela (padrão: "N alertas"). */
  alertLabel?: string;
  children?: SubItem[];
  /** Outra rota que pertence a este grupo. */
  also?: string;
}

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Tema automático',
  light: 'Tema claro',
  dark: 'Tema escuro',
};
const THEME_ICONS: Record<ThemePreference, LucideIcon> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};
const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

function isActive(location: { pathname: string }, to: string): boolean {
  if (to === '/') return location.pathname === '/';
  return location.pathname.startsWith(to);
}

export function Layout() {
  const {
    applications,
    tasks,
    tracks,
    topics,
    terms,
    projects,
    settings,
    disciplines,
    assessments,
  } = useData();
  const { now, today } = useToday();
  useTermAutoRelease();
  const reviewsToday = dailyReviewCount(
    dailyReview(topics, terms, today, studyLimitsOf(settings), tracks),
  );
  useDeadlineNotifications(now);
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(getThemePreference);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    '/candidaturas': true,
    '/aprendizado': true,
  });

  // Ctrl+K / Cmd+K abre a busca em qualquer tela.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const alerts = useMemo(
    () => collectAlerts(applications, tasks, now, { disciplines, assessments }),
    [applications, tasks, disciplines, assessments, now],
  );
  const urgent = alerts.overdue.length + alerts.today.length;

  const staleProjects = projects.filter((p) =>
    isProjectStale(p, today, projectStaleDaysOf(settings)),
  ).length;
  const activeIds = new Set(disciplines.filter((d) => d.status !== 'done').map((d) => d.id));
  const nav: NavEntry[] = [
    { label: 'Início', to: '/', icon: Home, alert: urgent || undefined },
    {
      label: 'Candidaturas',
      to: '/candidaturas',
      icon: Briefcase,
      also: '/curriculos',
      badge: applications.filter((a) => a.status !== 'closed').length || undefined,
      children: [{ label: 'Currículos', to: '/curriculos' }],
    },
    {
      label: 'Tarefas',
      to: '/tarefas',
      icon: ListChecks,
      badge: tasks.filter((t) => t.status !== 'done').length || undefined,
    },
    {
      label: 'Aprendizado',
      to: '/aprendizado',
      icon: GraduationCap,
      children: [
        {
          label: 'Revisão de hoje',
          to: '/aprendizado/revisao',
          badge: reviewsToday || undefined,
        },
        { label: 'Lacunas', to: '/aprendizado/lacunas' },
        { label: 'Diário de erros', to: '/aprendizado/erros' },
      ],
    },
    {
      label: 'Projetos',
      to: '/projetos',
      icon: FolderGit2,
      alert: staleProjects || undefined,
      alertLabel: `${staleProjects} ${staleProjects === 1 ? 'projeto parado' : 'projetos parados'}`,
    },
    {
      label: 'Faculdade',
      to: '/faculdade',
      icon: School,
      badge:
        assessments.filter((a) => isPending(a, now) && activeIds.has(a.disciplineId)).length ||
        undefined,
      children: sortDisciplines(disciplines.filter(isActiveDiscipline)).map((d) => ({
        label: d.name,
        to: `/faculdade/${d.id}`,
      })),
    },
    { label: 'Calendário', to: '/calendario', icon: CalendarDays },
  ];

  const layout = useMemo(
    () => ({ openSidebar: () => setSidebarOpen(true), openSearch: () => setSearchOpen(true) }),
    [],
  );
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const ThemeIcon = THEME_ICONS[theme];

  return (
    <LayoutContext.Provider value={layout}>
      <div className="app">
        <a className="skip-link" href="#conteudo">
          Pular para o conteúdo
        </a>
        {sidebarOpen && <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />}
        <aside
          className="sidebar"
          data-open={sidebarOpen}
          aria-label="Menu"
          onClick={(event) => {
            // Fecha a gaveta do celular ao escolher um link.
            if ((event.target as HTMLElement).closest('a')) setSidebarOpen(false);
          }}
        >
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                <rect x="0" y="0" width="3" height="12" rx="1" />
                <rect x="4.5" y="0" width="3" height="8.5" rx="1" />
                <rect x="9" y="0" width="3" height="5.5" rx="1" />
              </svg>
            </span>
            Painel<span>Carreira</span>
          </Link>

          <nav className="nav" aria-label="Principal">
            <button type="button" className="nav-item" onClick={() => setSearchOpen(true)}>
              <Search size={15} aria-hidden />
              <span className="label">Buscar</span>
              <kbd className="kbd hide-mobile">Ctrl K</kbd>
            </button>
            {nav.map((entry) => {
              const open = expanded[entry.to] ?? false;
              // Com o submenu fechado, o item pai também fica marcado nas telas filhas.
              const active =
                isActive(location, entry.to) ||
                (!open && entry.also !== undefined && location.pathname.startsWith(entry.also));
              return (
                <div key={entry.to}>
                  <div className="nav-row">
                    <Link
                      to={entry.to}
                      className={`nav-item${active ? ' active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                    >
                      <entry.icon size={15} aria-hidden />
                      <span className="label">{entry.label}</span>
                      {entry.alert ? (
                        <span
                          className="badge-alert"
                          aria-label={entry.alertLabel ?? `${entry.alert} alertas`}
                        >
                          {entry.alert}
                        </span>
                      ) : (
                        entry.badge !== undefined && <span className="badge">{entry.badge}</span>
                      )}
                      {entry.children && <span style={{ width: 22 }} />}
                    </Link>
                    {entry.children && (
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm chevron-btn"
                        aria-label={`${open ? 'Recolher' : 'Expandir'} ${entry.label}`}
                        aria-expanded={open}
                        onClick={() => setExpanded((e) => ({ ...e, [entry.to]: !open }))}
                      >
                        <ChevronRight size={14} className="chevron" data-open={open} aria-hidden />
                      </button>
                    )}
                  </div>
                  {entry.children && open && (
                    <div className="nav-sub">
                      {entry.children.map((child) => {
                        const childActive = isActive(location, child.to);
                        return (
                          <Link
                            key={child.to}
                            to={child.to}
                            className={`nav-item${childActive ? ' active' : ''}`}
                            aria-current={childActive ? 'page' : undefined}
                          >
                            <span className="label">{child.label}</span>
                            {child.badge !== undefined && (
                              <span className="badge">{child.badge}</span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <Link
              to="/ajustes"
              className={`nav-item${location.pathname === '/ajustes' ? ' active' : ''}`}
            >
              <Settings size={15} aria-hidden />
              <span className="label">Ajustes</span>
            </Link>
            <button
              type="button"
              className="nav-item"
              onClick={() => {
                const next = NEXT_THEME[theme];
                setThemePreference(next);
                setTheme(next);
              }}
              aria-label={`${THEME_LABELS[theme]}. Trocar tema`}
            >
              <ThemeIcon size={15} aria-hidden />
              <span className="label">{THEME_LABELS[theme]}</span>
            </button>
            <p className="local-note">
              <HardDrive size={14} aria-hidden />
              Dados salvos só neste aparelho
            </p>
          </div>
        </aside>

        <main id="conteudo" className="main" tabIndex={-1}>
          <BackupBanner />
          <Outlet />
        </main>
      </div>
      <AlertsSummary now={now} />
      <CommandPalette open={searchOpen} onClose={closeSearch} />
    </LayoutContext.Provider>
  );
}
