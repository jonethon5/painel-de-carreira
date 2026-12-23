import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  EyeOff,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  Plus,
  RefreshCw,
  Scale,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { daysBetween, formatShortDate, toLocalDate } from '../../domain/dates';
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, type ProjectStatus } from '../../domain/enums';
import { parseGithubUser, type ApiRepo } from '../../domain/github';
import {
  combinedLanguages,
  commitCalendar,
  isProjectStale,
  languageShares,
  projectIdleDays,
  projectStaleDaysOf,
  projectsSummary,
  repoName,
  sortProjects,
  weeklyCommits,
} from '../../domain/projects';
import { projectFieldsSchema } from '../../domain/schemas';
import type { Project } from '../../domain/types';
import { CommitHeatmap } from './CommitHeatmap';
import { LanguageBar } from './LanguageBar';
import { PROJECT_STATUS_CHIP, agoLabel, idleLabel, projectPath } from './presentation';
import { AUTO_SYNC_AFTER_MS, useGithubSync } from './useGithubSync';
import { WeeklySparkline } from './WeeklySparkline';

/** Títulos dos grupos da lista. */
const GROUP_TITLES: Record<ProjectStatus, string> = {
  active: 'Em andamento',
  idea: 'Ideias',
  paused: 'Pausados',
  done: 'Finalizados',
};

const COLLAPSED_KEY = 'painel.projetos.recolhidos';
/** Pausados e finalizados começam recolhidos: o que importa agora fica em cima. */
const DEFAULT_COLLAPSED: ProjectStatus[] = ['paused', 'done'];

function readCollapsed(): Set<ProjectStatus> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? 'null');
    if (Array.isArray(value)) {
      return new Set(
        value.filter((v): v is ProjectStatus => PROJECT_STATUSES.includes(v as ProjectStatus)),
      );
    }
  } catch {
    // Valor estragado: volta ao padrão.
  }
  return new Set(DEFAULT_COLLAPSED);
}

/** Dias entre um instante e hoje (pela data local). */
const daysSince = (instant: string, today: string) =>
  Math.max(0, daysBetween(toLocalDate(new Date(instant)), today));

/** Projetos pessoais, ligados aos repositórios públicos do GitHub. */
export function ProjectsPage() {
  const { store, projects, settings, ready } = useData();
  const { today } = useToday();
  const toast = useToast();
  const navigate = useNavigate();
  const github = useGithubSync();
  const [name, setName] = useState('');
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const user = settings.githubUser;
  const staleDays = projectStaleDaysOf(settings);

  // Ao abrir, busca sozinho se a última busca for antiga (no máximo a cada 6 horas).
  const autoSynced = useRef(false);
  const { sync } = github;
  useEffect(() => {
    if (!ready || !user || autoSynced.current) return;
    autoSynced.current = true;
    const last = settings.githubSyncedAt ? Date.parse(settings.githubSyncedAt) : 0;
    if (Date.now() - last > AUTO_SYNC_AFTER_MS) void sync(user);
  }, [ready, user, settings.githubSyncedAt, sync]);

  const groups = useMemo(() => {
    const sorted = sortProjects(projects);
    return PROJECT_STATUSES.map((status) => ({
      status,
      items: sorted.filter((p) => p.status === status),
    })).filter((g) => g.items.length > 0);
  }, [projects]);
  const linked = useMemo(() => projects.filter((p) => p.github), [projects]);
  const calendar = useMemo(() => commitCalendar(linked, today), [linked, today]);
  const stale = projects.filter((p) => isProjectStale(p, today, staleDays));

  const toggleGroup = (status: ProjectStatus, open: boolean) => {
    setCollapsed((current) => {
      if (open !== current.has(status)) return current;
      const next = new Set(current);
      if (open) next.delete(status);
      else next.add(status);
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const result = projectFieldsSchema.safeParse({ name, status: 'idea', stack: [] });
    if (!result.success) return;
    const project = await store.projects.create(result.data);
    setName('');
    toast('Projeto criado');
    navigate(projectPath(project.id));
  };

  return (
    <>
      <Topbar
        crumbs={[{ label: 'Projetos', icon: <FolderGit2 size={14} aria-hidden /> }]}
        actions={
          user && (
            <button
              type="button"
              className="btn"
              disabled={github.state.busy}
              onClick={() => void sync(user)}
            >
              <RefreshCw size={14} aria-hidden className={github.state.busy ? 'spin' : undefined} />
              {github.state.busy ? 'Buscando…' : 'Atualizar do GitHub'}
            </button>
          )
        }
      />

      <div className="content projects-page">
        <GithubBar github={github} />

        {github.newRepos.length > 0 && (
          <NewRepos
            key={projects.length === 0 ? 'first' : 'later'}
            repos={github.newRepos}
            today={today}
            busy={github.state.busy}
            startOpen={projects.length === 0}
            onAdd={async (repos) => {
              const created = await github.addRepos(repos);
              if (created.length > 0) {
                toast(
                  created.length === 1
                    ? '1 projeto adicionado'
                    : `${created.length} projetos adicionados`,
                );
              }
            }}
            onIgnore={(repos) => void github.ignoreRepos(repos)}
          />
        )}

        {stale.length > 0 && (
          <p className="project-stale-note" role="status">
            <AlertTriangle size={15} aria-hidden />
            {stale.length === 1
              ? `1 projeto em andamento está parado há ${staleDays} dias ou mais.`
              : `${stale.length} projetos em andamento estão parados há ${staleDays} dias ou mais.`}
          </p>
        )}

        {projects.length > 0 && <SummaryTiles projects={projects} linked={linked} today={today} />}

        <div className="projects-toolbar">
          <h2 className="projects-title">
            Seus projetos <span className="muted">{projects.length}</span>
          </h2>
          <form className="projects-new" onSubmit={(e) => void create(e)}>
            <label className="sr-only" htmlFor="project-new-name">
              Nome do novo projeto
            </label>
            <input
              id="project-new-name"
              className="input"
              placeholder="Projeto sem repositório (ex.: ideia de app)"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="btn" disabled={!name.trim()}>
              <Plus size={14} aria-hidden />
              Novo projeto
            </button>
          </form>
        </div>

        {projects.length === 0 ? (
          <EmptyState icon={<FolderGit2 size={28} aria-hidden />} title="Nenhum projeto ainda">
            {user
              ? 'Clique em "Atualizar do GitHub" para trazer seus repositórios, ou crie um projeto acima.'
              : 'Informe seu usuário do GitHub acima para trazer seus repositórios públicos.'}
          </EmptyState>
        ) : (
          groups.map(({ status, items }) => (
            <details
              key={status}
              className="project-group"
              open={!collapsed.has(status)}
              onToggle={(e) => toggleGroup(status, e.currentTarget.open)}
            >
              <summary className="project-group-head">
                <ChevronDown size={15} aria-hidden className="project-group-open" />
                <ChevronRight size={15} aria-hidden className="project-group-closed" />
                <h3>{GROUP_TITLES[status]}</h3>
                <span className="pill-count">{items.length}</span>
              </summary>
              <ul className="project-grid">
                {items.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    today={today}
                    stale={isProjectStale(project, today, staleDays)}
                  />
                ))}
              </ul>
            </details>
          ))
        )}

        {linked.length > 0 && (
          <CommitHeatmap calendar={calendar} today={today} title="Atividade no último ano" />
        )}
      </div>
    </>
  );
}

/** Os números do topo: o que está em andamento, o ritmo de commits e as linguagens. */
function SummaryTiles({
  projects,
  linked,
  today,
}: {
  projects: Project[];
  linked: Project[];
  today: string;
}) {
  const summary = useMemo(() => projectsSummary(projects, today), [projects, today]);
  const languages = useMemo(() => languageShares(combinedLanguages(linked), 3), [linked]);
  const last = summary.last;
  return (
    <section className="project-stats" aria-label="Resumo dos projetos">
      <div className="project-stat">
        <span className="project-stat-label">Em andamento</span>
        <span className="project-stat-value">{summary.active}</span>
        <span className="project-stat-sub">
          de {summary.total} {summary.total === 1 ? 'projeto' : 'projetos'}
        </span>
      </div>
      {linked.length > 0 && (
        <div className="project-stat">
          <span className="project-stat-label">Commits em 30 dias</span>
          <span className="project-stat-value">{summary.commits30}</span>
          <span className="project-stat-sub">
            {summary.activeDays30 === 0
              ? 'nenhum dia com commit'
              : `em ${summary.activeDays30} ${summary.activeDays30 === 1 ? 'dia' : 'dias diferentes'}`}
          </span>
        </div>
      )}
      {last && (
        <Link to={projectPath(last.project.id)} className="project-stat project-stat-link">
          <span className="project-stat-label">Último commit</span>
          <span className="project-stat-value">
            {agoLabel(daysSince(last.date, today), toLocalDate(new Date(last.date)), today)}
          </span>
          <span className="project-stat-sub project-stat-clip">
            <strong>{last.project.name}</strong>
            {last.message && ` · ${last.message}`}
          </span>
        </Link>
      )}
      {languages.length > 0 && (
        <div className="project-stat project-stat-wide">
          <span className="project-stat-label">Linguagens no seu código</span>
          <LanguageBar shares={languages} size="md" />
        </div>
      )}
    </section>
  );
}
function GithubBar({ github }: { github: ReturnType<typeof useGithubSync> }) {
  const { settings, store } = useData();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(settings.githubUser ?? '');
  const [invalid, setInvalid] = useState(false);
  const user = settings.githubUser;
  const { state } = github;

  const connect = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseGithubUser(draft);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (await github.sync(parsed)) setEditing(false);
  };

  const messages = (
    <>
      {state.error && (
        <p className="field-error" role="alert">
          {state.error}
        </p>
      )}
      {state.notice && (
        <p className="project-notice" role="status">
          {state.notice}
        </p>
      )}
    </>
  );

  if (!user || editing) {
    return (
      <section className="github-connect" aria-labelledby="github-connect-title">
        <h2 id="github-connect-title">
          <GitBranch size={16} aria-hidden /> Ligar ao GitHub
        </h2>
        <p className="muted">
          O painel lê os seus repositórios públicos na API do GitHub, sem senha nem chave. Só o nome
          de usuário sai do aparelho; os seus dados continuam aqui.
        </p>
        <form className="github-connect-form" onSubmit={(e) => void connect(e)}>
          <label className="sr-only" htmlFor="github-user">
            Usuário do GitHub
          </label>
          <input
            id="github-user"
            className="input"
            placeholder="Seu usuário (ex.: github.com/seu-usuario)"
            value={draft}
            maxLength={120}
            autoComplete="off"
            aria-invalid={invalid || undefined}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim() || state.busy}>
            {state.busy ? 'Buscando…' : 'Buscar repositórios'}
          </button>
          {user && (
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancelar
            </button>
          )}
        </form>
        {invalid && <p className="field-error">Usuário do GitHub inválido.</p>}
        {messages}
      </section>
    );
  }

  return (
    <div className="github-bar">
      <span className="github-bar-user">
        <GitBranch size={15} aria-hidden />
        <a href={`https://github.com/${user}`} target="_blank" rel="noopener noreferrer">
          @{user}
        </a>
      </span>
      <span className="muted">
        {settings.githubSyncedAt
          ? `Atualizado ${formatDistanceToNow(new Date(settings.githubSyncedAt), { addSuffix: true, locale: ptBR })}`
          : 'Ainda não buscado'}
        {state.remaining !== undefined && ` · ${state.remaining} consultas restantes nesta hora`}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setDraft(user);
          setEditing(true);
        }}
      >
        Trocar usuário
      </button>
      {(settings.githubIgnored?.length ?? 0) > 0 && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            await store.settings.update({ githubIgnored: [] });
            await github.sync(user);
          }}
        >
          Mostrar {settings.githubIgnored?.length} ignorado
          {settings.githubIgnored?.length === 1 ? '' : 's'}
        </button>
      )}
      {messages}
    </div>
  );
}

function NewRepos({
  repos,
  today,
  busy,
  startOpen,
  onAdd,
  onIgnore,
}: {
  repos: ApiRepo[];
  today: string;
  busy: boolean;
  /** Na primeira vez (sem projetos) a lista já vem aberta. */
  startOpen: boolean;
  onAdd: (repos: ApiRepo[]) => Promise<void>;
  onIgnore: (repos: ApiRepo[]) => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const count = repos.length === 1 ? '1 repositório' : `${repos.length} repositórios`;

  if (!open) {
    return (
      <div className="new-repos-line" role="status">
        <GitBranch size={14} aria-hidden />
        <span>
          {count} do GitHub {repos.length === 1 ? 'ainda não está' : 'ainda não estão'} no painel.
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
          Ver e escolher
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          title="Não mostrar mais estes repositórios"
          onClick={() => onIgnore(repos)}
        >
          <EyeOff size={13} aria-hidden />
          Ignorar {repos.length === 1 ? '' : 'todos'}
        </button>
      </div>
    );
  }

  return (
    <section className="new-repos" aria-labelledby="new-repos-title">
      <div className="new-repos-head">
        <h2 id="new-repos-title">
          Novos no GitHub <span className="muted">{repos.length}</span>
        </h2>
        <span className="new-repos-head-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void onAdd(repos)}
          >
            <Plus size={14} aria-hidden />
            {repos.length === 1 ? 'Adicionar' : `Adicionar todos (${repos.length})`}
          </button>
          {repos.length > 1 && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              title="Não mostrar mais estes repositórios"
              onClick={() => onIgnore(repos)}
            >
              <EyeOff size={14} aria-hidden />
              Ignorar todos
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Recolher
          </button>
        </span>
      </div>
      <ul className="new-repos-list">
        {repos.map((repo) => (
          <li key={repo.id}>
            <span className="new-repo-text">
              <strong>{repoName(repo.full_name)}</strong>
              {repo.fork && <span className="chip">fork</span>}
              {repo.archived && <span className="chip">arquivado</span>}
              <span className="muted">
                {[
                  repo.language,
                  repo.pushed_at &&
                    `último push em ${formatShortDate(toLocalDate(new Date(repo.pushed_at)), today)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {repo.description && <span className="new-repo-desc">{repo.description}</span>}
            </span>
            <span className="new-repo-actions">
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                aria-label={`Adicionar ${repoName(repo.full_name)}`}
                onClick={() => void onAdd([repo])}
              >
                <Plus size={13} aria-hidden />
                Adicionar
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                aria-label={`Ignorar ${repoName(repo.full_name)}`}
                title="Não mostrar mais"
                onClick={() => onIgnore([repo])}
              >
                <EyeOff size={13} aria-hidden />
                Ignorar
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProjectCard({
  project,
  today,
  stale,
}: {
  project: Project;
  today: string;
  stale: boolean;
}) {
  const idle = projectIdleDays(project, today);
  const github = project.github;
  const languages = useMemo(() => languageShares(github?.languages, 3), [github?.languages]);
  const weeks = useMemo(() => weeklyCommits([project], today), [project, today]);
  const commits12 = weeks.reduce((sum, w) => sum + w.count, 0);
  const lastCommit = github?.recentCommits?.[0];
  return (
    <li className="project-card" data-stale={stale || undefined}>
      <div className="project-card-head">
        <Link to={projectPath(project.id)} className="project-card-link">
          {project.name}
        </Link>
        <span className={PROJECT_STATUS_CHIP[project.status]}>
          {PROJECT_STATUS_LABELS[project.status]}
        </span>
      </div>
      {project.description ? (
        <p className="project-card-desc">{project.description}</p>
      ) : (
        <p className="project-card-desc project-card-empty">Sem descrição.</p>
      )}

      {languages.length > 0 ? (
        <LanguageBar shares={languages} />
      ) : (
        project.stack.length > 0 && (
          <ul className="project-card-stack" aria-label="Tecnologias">
            {project.stack.slice(0, 4).map((tech) => (
              <li key={tech} className="chip">
                {tech}
              </li>
            ))}
            {project.stack.length > 4 && <li className="muted">+{project.stack.length - 4}</li>}
          </ul>
        )
      )}

      {github && (
        <div className="project-card-activity">
          <WeeklySparkline weeks={weeks} today={today} />
          <span className="project-card-activity-text">
            <strong>{commits12}</strong> {commits12 === 1 ? 'commit' : 'commits'}
            <span className="muted"> em 12 semanas</span>
          </span>
        </div>
      )}

      {lastCommit && (
        <p className="project-card-commit" title={lastCommit.message}>
          <GitCommitHorizontal size={13} aria-hidden />
          <span className="project-card-commit-msg">{lastCommit.message}</span>
          <span className="muted">
            {agoLabel(
              daysSince(lastCommit.date, today),
              toLocalDate(new Date(lastCommit.date)),
              today,
            )}
          </span>
        </p>
      )}

      <div className="project-card-meta">
        {github && github.stars > 0 && (
          <span title="Estrelas">
            <Star size={12} aria-hidden /> {github.stars}
          </span>
        )}
        {github && (github.forks ?? 0) > 0 && (
          <span title="Forks">
            <GitFork size={12} aria-hidden /> {github.forks}
          </span>
        )}
        {github?.license && (
          <span title="Licença">
            <Scale size={12} aria-hidden /> {github.license}
          </span>
        )}
        {!github && <span>Sem repositório</span>}
        <span className={stale ? 'project-idle project-idle-stale' : 'project-idle'}>
          {stale && <AlertTriangle size={12} aria-hidden />}
          {idleLabel(idle)}
        </span>
      </div>
    </li>
  );
}
