import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, EyeOff, FolderGit2, GitBranch, Plus, RefreshCw, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { formatShortDate, toLocalDate } from '../../domain/dates';
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, type ProjectStatus } from '../../domain/enums';
import { parseGithubUser, type ApiRepo } from '../../domain/github';
import {
  commitCalendar,
  isProjectStale,
  projectIdleDays,
  projectStaleDaysOf,
  repoName,
  sortProjects,
} from '../../domain/projects';
import { projectFieldsSchema } from '../../domain/schemas';
import type { Project } from '../../domain/types';
import { CommitHeatmap } from './CommitHeatmap';
import { PROJECT_STATUS_CHIP, idleLabel, projectPath } from './presentation';
import { AUTO_SYNC_AFTER_MS, useGithubSync } from './useGithubSync';

type Filter = 'all' | ProjectStatus;

/** Projetos pessoais, ligados aos repositórios públicos do GitHub. */
export function ProjectsPage() {
  const { store, projects, settings, ready } = useData();
  const { today } = useToday();
  const toast = useToast();
  const navigate = useNavigate();
  const github = useGithubSync();
  const [filter, setFilter] = useState<Filter>('all');
  const [name, setName] = useState('');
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

  const sorted = useMemo(() => sortProjects(projects), [projects]);
  const counts = useMemo(() => {
    const map = new Map<Filter, number>([['all', projects.length]]);
    for (const p of projects) map.set(p.status, (map.get(p.status) ?? 0) + 1);
    return map;
  }, [projects]);
  const visible = filter === 'all' ? sorted : sorted.filter((p) => p.status === filter);
  const linked = projects.filter((p) => p.github);
  const calendar = useMemo(() => commitCalendar(linked, today), [linked, today]);
  const stale = projects.filter((p) => isProjectStale(p, today, staleDays));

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
            repos={github.newRepos}
            today={today}
            busy={github.state.busy}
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
            onIgnore={(repo) => void github.ignoreRepo(repo)}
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

        {linked.length > 0 && <CommitHeatmap calendar={calendar} today={today} />}

        <div className="projects-toolbar">
          <div className="segmented" role="group" aria-label="Filtrar por status">
            {(['all', ...PROJECT_STATUSES] as const).map((value) => (
              <button
                key={value}
                type="button"
                className="pill"
                data-active={filter === value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {value === 'all' ? 'Todos' : PROJECT_STATUS_LABELS[value]}
                <span className="pill-count">{counts.get(value) ?? 0}</span>
              </button>
            ))}
          </div>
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
        ) : visible.length === 0 ? (
          <p className="muted">Nenhum projeto com esse status.</p>
        ) : (
          <ul className="project-grid">
            {visible.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                today={today}
                stale={isProjectStale(project, today, staleDays)}
              />
            ))}
          </ul>
        )}
      </div>
    </>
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
  onAdd,
  onIgnore,
}: {
  repos: ApiRepo[];
  today: string;
  busy: boolean;
  onAdd: (repos: ApiRepo[]) => Promise<void>;
  onIgnore: (repo: ApiRepo) => void;
}) {
  return (
    <section className="new-repos" aria-labelledby="new-repos-title">
      <div className="new-repos-head">
        <h2 id="new-repos-title">
          Novos no GitHub <span className="muted">{repos.length}</span>
        </h2>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void onAdd(repos)}
        >
          <Plus size={14} aria-hidden />
          {repos.length === 1 ? 'Adicionar' : `Adicionar todos (${repos.length})`}
        </button>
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
                onClick={() => onIgnore(repo)}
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
      {project.description && <p className="project-card-desc">{project.description}</p>}
      <div className="project-card-meta">
        {github?.language && <span className="project-lang">{github.language}</span>}
        {github && github.stars > 0 && (
          <span>
            <Star size={12} aria-hidden /> {github.stars}
          </span>
        )}
        {github && <GitBranch size={12} aria-label="Ligado ao GitHub" />}
        <span className={stale ? 'project-idle project-idle-stale' : 'project-idle'}>
          {stale && <AlertTriangle size={12} aria-hidden />}
          {idleLabel(idle)}
        </span>
      </div>
    </li>
  );
}
