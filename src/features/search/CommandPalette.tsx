import {
  BookA,
  Briefcase,
  CalendarDays,
  FolderGit2,
  GraduationCap,
  Home,
  ListChecks,
  Plus,
  Repeat,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { normalizeSearch } from '../../domain/applications';
import {
  APPLICATION_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
  TOPIC_STATUS_LABELS,
} from '../../domain/enums';

interface Result {
  id: string;
  group: string;
  title: string;
  hint?: string;
  icon: LucideIcon;
  to: string;
}

const ACTIONS: Result[] = [
  {
    id: 'a-new-app',
    group: 'Ações',
    title: 'Nova candidatura',
    icon: Plus,
    to: '/candidaturas?novo=1',
  },
  { id: 'a-new-task', group: 'Ações', title: 'Nova tarefa', icon: Plus, to: '/tarefas?novo=1' },
  { id: 'g-home', group: 'Ir para', title: 'Início', icon: Home, to: '/' },
  { id: 'g-apps', group: 'Ir para', title: 'Candidaturas', icon: Briefcase, to: '/candidaturas' },
  { id: 'g-tasks', group: 'Ir para', title: 'Tarefas', icon: ListChecks, to: '/tarefas' },
  {
    id: 'g-learn',
    group: 'Ir para',
    title: 'Aprendizado',
    icon: GraduationCap,
    to: '/aprendizado',
  },
  {
    id: 'g-review',
    group: 'Ir para',
    title: 'Revisão de hoje',
    icon: Repeat,
    to: '/aprendizado/revisao',
  },
  { id: 'g-terms', group: 'Ir para', title: 'Termos', icon: BookA, to: '/aprendizado/termos' },
  { id: 'g-projects', group: 'Ir para', title: 'Projetos', icon: FolderGit2, to: '/projetos' },
  { id: 'g-cal', group: 'Ir para', title: 'Calendário', icon: CalendarDays, to: '/calendario' },
  { id: 'g-settings', group: 'Ir para', title: 'Ajustes e backup', icon: Settings, to: '/ajustes' },
];

const MAX_PER_GROUP = 8;

/** Busca global (Ctrl+K): candidaturas, tarefas, tópicos de estudo, ações e páginas. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { applications, tasks, topics, terms, tracks, projects } = useData();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const q = normalizeSearch(query);
    const matches = (...texts: (string | undefined)[]) =>
      normalizeSearch(texts.filter(Boolean).join(' ')).includes(q);
    const actions = q ? ACTIONS.filter((a) => matches(a.title)) : ACTIONS;
    if (!q) return actions;
    const apps = applications
      .filter((a) => matches(a.company, a.role, a.location, a.notes))
      .slice(0, MAX_PER_GROUP)
      .map<Result>((a) => ({
        id: `app-${a.id}`,
        group: 'Candidaturas',
        title: `${a.company} · ${a.role}`,
        hint: APPLICATION_STATUS_LABELS[a.status],
        icon: Briefcase,
        to: `/candidaturas?abrir=${a.id}`,
      }));
    const found = tasks
      .filter((t) => matches(t.title, t.description, t.tags.join(' ')))
      .slice(0, MAX_PER_GROUP)
      .map<Result>((t) => ({
        id: `task-${t.id}`,
        group: 'Tarefas',
        title: t.title,
        hint: TASK_STATUS_LABELS[t.status],
        icon: ListChecks,
        to: `/tarefas?abrir=${t.id}`,
      }));
    const trackNames = new Map(tracks.map((t) => [t.id, t.name]));
    const studied = topics
      .filter((t) => matches(t.title, t.oneLiner, t.explanation, trackNames.get(t.trackId)))
      .slice(0, MAX_PER_GROUP)
      .map<Result>((t) => ({
        id: `topic-${t.id}`,
        group: 'Aprendizado',
        title: t.title,
        hint: `${trackNames.get(t.trackId) ?? ''} · ${TOPIC_STATUS_LABELS[t.status]}`,
        icon: GraduationCap,
        to: `/aprendizado/topico/${t.id}`,
      }));
    const glossary = terms
      .filter((t) => matches(t.name, t.acronym, t.meaning, t.area))
      .slice(0, MAX_PER_GROUP)
      .map<Result>((t) => ({
        id: `term-${t.id}`,
        group: 'Termos',
        title: t.acronym ? `${t.name} (${t.acronym})` : t.name,
        hint:
          [t.trackId ? trackNames.get(t.trackId) : undefined, t.area].filter(Boolean).join(' · ') ||
          undefined,
        icon: BookA,
        to: `/aprendizado/termos/${t.id}`,
      }));
    const portfolio = projects
      .filter((p) => matches(p.name, p.description, p.stack.join(' '), p.github?.fullName))
      .slice(0, MAX_PER_GROUP)
      .map<Result>((p) => ({
        id: `project-${p.id}`,
        group: 'Projetos',
        title: p.name,
        hint: PROJECT_STATUS_LABELS[p.status],
        icon: FolderGit2,
        to: `/projetos/${p.id}`,
      }));
    return [...apps, ...found, ...studied, ...glossary, ...portfolio, ...actions];
  }, [query, applications, tasks, topics, terms, tracks, projects]);

  const close = () => {
    setQuery('');
    setSelected(0);
    onClose();
  };

  const go = (result: Result | undefined) => {
    if (!result) return;
    close();
    navigate(result.to);
  };

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="Buscar"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="palette-search">
        <Search size={16} aria-hidden />
        <input
          className="palette-input"
          autoFocus
          placeholder="Buscar candidaturas, tarefas ou ações"
          value={query}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={results[selected] ? `palette-${results[selected].id}` : undefined}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSelected((i) => Math.min(i + 1, results.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setSelected((i) => Math.max(i - 1, 0));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              go(results[selected]);
            }
          }}
        />
      </div>
      <div className="palette-results" id="palette-results" role="listbox" ref={listRef}>
        {results.length === 0 && <p className="palette-empty">Nada encontrado para “{query}”.</p>}
        {results.map((result, index) => {
          const header =
            index === 0 || results[index - 1]?.group !== result.group ? result.group : null;
          return (
            <div key={result.id}>
              {header && <div className="palette-group">{header}</div>}
              <button
                type="button"
                id={`palette-${result.id}`}
                role="option"
                aria-selected={index === selected}
                data-index={index}
                className="palette-item"
                tabIndex={-1}
                onMouseMove={() => setSelected(index)}
                onClick={() => go(result)}
              >
                <result.icon size={15} aria-hidden />
                <span className="title">{result.title}</span>
                {result.hint && <span className="hint">{result.hint}</span>}
              </button>
            </div>
          );
        })}
      </div>
      <footer className="palette-footer" aria-hidden>
        <span>
          <kbd className="kbd">↑</kbd>
          <kbd className="kbd">↓</kbd> andar
        </span>
        <span>
          <kbd className="kbd">Enter</kbd> abrir
        </span>
        <span>
          <kbd className="kbd">Esc</kbd> fechar
        </span>
      </footer>
    </dialog>
  );
}
