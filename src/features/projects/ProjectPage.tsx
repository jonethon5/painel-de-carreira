import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Check, ExternalLink, FolderGit2, GitBranch, Globe, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { StatusIcon } from '../../components/StatusIcon';
import { Topbar } from '../../components/Topbar';
import { formatShortDate, toLocalDate } from '../../domain/dates';
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES } from '../../domain/enums';
import { parseRepoRef, repoKey } from '../../domain/github';
import {
  commitCalendar,
  isProjectStale,
  projectIdleDays,
  projectStaleDaysOf,
} from '../../domain/projects';
import { projectFieldsSchema } from '../../domain/schemas';
import type { EntityPatch, Project } from '../../domain/types';
import { AutoField } from '../learning/AutoField';
import { MarkdownView } from '../learning/MarkdownView';
import { CommitHeatmap } from './CommitHeatmap';
import { PROJECT_STATUS_ICON, idleLabel, projectsPath } from './presentation';
import { useGithubSync } from './useGithubSync';

export function ProjectPage() {
  const { projectId } = useParams();
  const { projects, ready } = useData();
  if (!ready) return null;
  const project = projects.find((p) => p.id === projectId);
  if (!project) return <Navigate to={projectsPath} replace />;
  // A chave mantém os rascunhos dos campos enquanto o projeto é salvo.
  return <ProjectSheet key={project.id} project={project} />;
}

function ProjectSheet({ project }: { project: Project }) {
  const { store, settings } = useData();
  const { today } = useToday();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const github = useGithubSync();
  const save = (patch: EntityPatch<Project>) => void store.projects.update(project.id, patch);
  const snapshot = project.github;
  const idle = projectIdleDays(project, today);
  const stale = isProjectStale(project, today, projectStaleDaysOf(settings));

  const remove = async () => {
    const ok = await confirm({
      title: `Excluir o projeto “${project.name}”?`,
      message: snapshot
        ? 'O repositório continua no GitHub e não volta para a lista de novos.'
        : 'As anotações deste projeto serão apagadas.',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    if (snapshot) {
      const ignored = new Set(settings.githubIgnored ?? []);
      ignored.add(repoKey(snapshot.fullName));
      await store.settings.update({ githubIgnored: [...ignored] });
    }
    await store.projects.remove(project.id);
    toast('Projeto excluído');
    navigate(projectsPath);
  };

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Projetos', to: projectsPath, icon: <FolderGit2 size={14} aria-hidden /> },
          { label: project.name },
        ]}
        actions={<span className="muted hide-mobile">Salvo automaticamente</span>}
      />

      <div className="content lesson project-sheet">
        <div className="lesson-main">
          <header className="lesson-head">
            <span className="lesson-kicker">
              <FolderGit2 size={13} aria-hidden /> Projeto
              {snapshot && ` · ${snapshot.fullName}`}
            </span>
            <NameInput project={project} onSave={(name) => save({ name })} />
            <div className="project-links">
              {project.repoUrl && (
                <a href={project.repoUrl} target="_blank" rel="noopener noreferrer">
                  <GitBranch size={14} aria-hidden /> Repositório
                  <ExternalLink size={12} aria-hidden />
                </a>
              )}
              {project.siteUrl && (
                <a href={project.siteUrl} target="_blank" rel="noopener noreferrer">
                  <Globe size={14} aria-hidden /> Site
                  <ExternalLink size={12} aria-hidden />
                </a>
              )}
            </div>
          </header>

          <section className="lesson-section">
            <AutoField
              label="Descrição"
              value={project.description}
              onSave={(description) => save({ description })}
              rows={3}
              maxLength={2000}
              placeholder="O que o projeto faz e o problema que resolve."
            />
            <StackField project={project} onSave={(stack) => save({ stack })} />
            <AutoField
              label="Anotações e próximos passos"
              value={project.notes}
              onSave={(notes) => save({ notes })}
              rows={6}
              maxLength={20000}
              placeholder="O que falta, ideias, o que aprendeu. Bom para falar do projeto na entrevista."
            />
          </section>

          {snapshot && (
            <CommitHeatmap
              calendar={commitCalendar([project], today)}
              today={today}
              title="Commits deste projeto no último ano"
              showProjects={false}
            />
          )}

          {snapshot && (
            <section className="lesson-section project-readme" aria-labelledby="project-readme">
              <h2 id="project-readme">README</h2>
              {snapshot.readme ? (
                <MarkdownView source={snapshot.readme} trackName={snapshot.language} />
              ) : (
                <p className="muted">
                  {snapshot.detailsFor
                    ? 'Este repositório não tem README.'
                    : 'O README ainda não foi buscado. Clique em "Atualizar do GitHub" ao lado.'}
                </p>
              )}
              <p className="section-hint">
                Imagens e links do README ficam de fora: o painel não carrega nada de fora.
              </p>
            </section>
          )}
        </div>

        <aside className="lesson-side">
          <div className="side-card">
            <h3>Status</h3>
            <div className="status-list" role="group" aria-label="Status do projeto">
              {PROJECT_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={project.status === status}
                  onClick={() => save({ status })}
                >
                  <StatusIcon kind={PROJECT_STATUS_ICON[status]} />
                  {PROJECT_STATUS_LABELS[status]}
                </button>
              ))}
            </div>
          </div>

          <div className="side-card">
            <h3>Atividade</h3>
            <p className={stale ? 'project-idle project-idle-stale' : 'project-idle'}>
              {idleLabel(idle)}
            </p>
            {snapshot?.pushedAt && (
              <p className="side-hint">
                Último push no GitHub:{' '}
                {formatShortDate(toLocalDate(new Date(snapshot.pushedAt)), today)}
              </p>
            )}
            <button
              type="button"
              className="btn btn-sm"
              disabled={project.workedOn === today}
              onClick={() => save({ workedOn: today })}
            >
              <Check size={13} aria-hidden />
              {project.workedOn === today ? 'Mexeu hoje' : 'Mexi hoje'}
            </button>
            <p className="side-hint">
              Para quando você trabalhou sem fazer push (estudo, desenho, testes).
            </p>
          </div>

          <div className="side-card">
            <h3>GitHub</h3>
            <LinkInput
              label="Link do repositório"
              placeholder="https://github.com/usuario/repo"
              value={project.repoUrl}
              onSave={(repoUrl) => save({ repoUrl })}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={github.state.busy || !parseRepoRef(project.repoUrl ?? snapshot?.fullName)}
              onClick={async () => {
                if (await github.syncProject(project)) toast('Projeto atualizado do GitHub');
              }}
            >
              <RefreshCw size={13} aria-hidden />
              {github.state.busy ? 'Buscando…' : 'Atualizar do GitHub'}
            </button>
            {snapshot && (
              <p className="side-hint">
                Buscado{' '}
                {formatDistanceToNow(new Date(snapshot.syncedAt), {
                  addSuffix: true,
                  locale: ptBR,
                })}
                {snapshot.archived && ' · repositório arquivado'}
              </p>
            )}
            {github.state.error && (
              <p className="field-error" role="alert">
                {github.state.error}
              </p>
            )}
            {github.state.notice && <p className="side-hint">{github.state.notice}</p>}
          </div>

          <div className="side-card">
            <h3>Site ou demonstração</h3>
            <LinkInput
              label="Link do site"
              placeholder="https://"
              value={project.siteUrl}
              onSave={(siteUrl) => save({ siteUrl })}
            />
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-danger-text"
            onClick={() => void remove()}
          >
            <Trash2 size={14} aria-hidden />
            Excluir projeto
          </button>
        </aside>
      </div>
    </>
  );
}

function NameInput({ project, onSave }: { project: Project; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState(project.name);
  const commit = () => {
    const name = draft.trim();
    if (!name) setDraft(project.name);
    else if (name !== project.name) onSave(name);
  };
  return (
    <h1 className="lesson-title">
      <label className="sr-only" htmlFor="project-name">
        Nome do projeto
      </label>
      <input
        id="project-name"
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </h1>
  );
}

/** Tecnologias separadas por vírgula. */
function StackField({ project, onSave }: { project: Project; onSave: (stack: string[]) => void }) {
  const [draft, setDraft] = useState(project.stack.join(', '));
  const commit = () => {
    const seen = new Set<string>();
    const stack = draft
      .split(',')
      .map((t) => t.trim().slice(0, 40))
      .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
      .slice(0, 30);
    setDraft(stack.join(', '));
    if (stack.join('\u0000') !== project.stack.join('\u0000')) onSave(stack);
  };
  return (
    <label className="field">
      <span className="field-label">Tecnologias</span>
      <input
        className="input"
        value={draft}
        placeholder="Node.js, TypeScript, PostgreSQL"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span className="field-hint">
        Separe por vírgula. Do GitHub vêm a linguagem e os tópicos.
      </span>
    </label>
  );
}

/** Link que só salva se for um endereço válido. */
function LinkInput({
  label,
  placeholder,
  value,
  onSave,
}: {
  label: string;
  placeholder: string;
  value: string | undefined;
  onSave: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const [error, setError] = useState('');
  const commit = () => {
    const text = draft.trim();
    if (text === (value ?? '')) {
      setError('');
      return;
    }
    const withProtocol = text && !/^https?:\/\//i.test(text) ? `https://${text}` : text;
    const result = projectFieldsSchema.shape.repoUrl.safeParse(withProtocol || undefined);
    if (!result.success) {
      setError('Link inválido');
      return;
    }
    setError('');
    setDraft(result.data ?? '');
    onSave(result.data);
  };
  return (
    <label className="field">
      <span className="sr-only">{label}</span>
      <input
        className="input"
        type="url"
        inputMode="url"
        value={draft}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}
