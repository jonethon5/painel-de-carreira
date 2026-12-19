import {
  Briefcase,
  ChevronDown,
  Globe,
  Kanban as KanbanIcon,
  List,
  Plus,
  Search,
  Tag,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { FilterPill } from '../../components/FilterPill';
import { Kanban, type KanbanColumn } from '../../components/Kanban';
import { StatusIcon } from '../../components/StatusIcon';
import { Topbar } from '../../components/Topbar';
import {
  applicationStatusPatch,
  filterApplications,
  newApplication,
} from '../../domain/applications';
import {
  APPLICATION_SOURCE_LABELS,
  APPLICATION_SOURCES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  APPLICATION_TYPE_LABELS,
  APPLICATION_TYPES,
  type ApplicationSource,
  type ApplicationStatus,
  type ApplicationType,
  type CloseReason,
} from '../../domain/enums';
import type { Application, ApplicationFields } from '../../domain/types';
import { ApplicationCard, ApplicationRow } from './ApplicationCard';
import { ApplicationForm } from './ApplicationForm';
import { CloseReasonDialog } from './CloseReasonDialog';
import { APPLICATION_STATUS_ICON } from './presentation';

const EMPTY_LABELS: Record<ApplicationStatus, string> = {
  to_apply: 'Nenhuma vaga para aplicar',
  applied: 'Nenhuma candidatura enviada',
  interview: 'Nenhum teste ou entrevista',
  closed: 'Nenhum processo encerrado',
};

const COLUMNS: KanbanColumn<ApplicationStatus>[] = APPLICATION_STATUSES.map((id) => ({
  id,
  label: APPLICATION_STATUS_LABELS[id],
  icon: APPLICATION_STATUS_ICON[id],
  emptyLabel: EMPTY_LABELS[id],
}));

/** Ordem: prazo mais próximo primeiro; depois, as alteradas mais recentemente. */
function sortApplications(apps: Application[]): Application[] {
  const key = (a: Application) =>
    a.status === 'closed' || !a.deadlineDate
      ? '9999'
      : `${a.deadlineDate}${a.deadlineTime ?? '23:59'}`;
  return [...apps].sort(
    (a, b) => key(a).localeCompare(key(b)) || b.updatedAt.localeCompare(a.updatedAt),
  );
}

type Editing =
  { mode: 'new'; status: ApplicationStatus } | { mode: 'edit'; app: Application } | null;
type View = 'quadro' | 'lista';

export function ApplicationsPage() {
  const { store, applications, settings, ready } = useData();
  const { now, today } = useToday();
  const confirm = useConfirm();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('visao') === 'lista' ? 'lista' : 'quadro';

  const [query, setQuery] = useState('');
  const [sources, setSources] = useState<ApplicationSource[]>([]);
  const [types, setTypes] = useState<ApplicationType[]>([]);
  const [editingState, setEditing] = useState<Editing>(null);
  const [closing, setClosing] = useState<Application | null>(null);
  const [collapsed, setCollapsed] = useState<Partial<Record<ApplicationStatus, boolean>>>({});

  // Links vindos da busca (Ctrl+K): ?abrir=<id> e ?novo=1 abrem o painel.
  const openId = params.get('abrir');
  const fromUrl: Editing = openId
    ? (() => {
        const app = applications.find((a) => a.id === openId);
        return app ? { mode: 'edit', app } : null;
      })()
    : params.get('novo')
      ? { mode: 'new', status: 'to_apply' }
      : null;
  const editing = editingState ?? fromUrl;

  const closeEditor = () => {
    setEditing(null);
    if (fromUrl) {
      const next = new URLSearchParams(params);
      next.delete('abrir');
      next.delete('novo');
      setParams(next, { replace: true });
    }
  };

  const visible = useMemo(
    () => sortApplications(filterApplications(applications, { query, sources, types })),
    [applications, query, sources, types],
  );
  const appliedToday = applications.filter((a) => a.appliedDate === today).length;
  const goalPercent = Math.min(100, Math.round((appliedToday / settings.dailyGoal) * 100));

  const setView = (next: View) => {
    const p = new URLSearchParams(params);
    p.set('visao', next);
    setParams(p, { replace: true });
  };

  const move = async (app: Application, to: ApplicationStatus, reason?: CloseReason) => {
    if (to === 'closed' && !reason) {
      setClosing(app);
      return;
    }
    await store.applications.update(app.id, applicationStatusPatch(app, to, new Date(), reason));
    toast(`Movida para ${APPLICATION_STATUS_LABELS[to]}`);
  };

  const remove = async (app: Application) => {
    const ok = await confirm({
      title: 'Excluir candidatura?',
      message: `${app.company} · ${app.role}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await store.applications.remove(app.id);
    toast('Candidatura excluída');
    return true;
  };

  const save = async (fields: ApplicationFields) => {
    if (editing?.mode === 'edit') {
      const current = editing.app;
      const statusPatch =
        fields.status !== current.status
          ? applicationStatusPatch(current, fields.status, new Date(), fields.closeReason)
          : {};
      await store.applications.update(current.id, {
        ...fields,
        ...statusPatch,
        appliedDate: fields.appliedDate ?? statusPatch.appliedDate,
      });
      toast('Candidatura salva');
    } else {
      await store.applications.create(newApplication(fields, new Date()));
      toast('Candidatura criada');
    }
    closeEditor();
  };

  const viewProps = (app: Application) => ({
    app,
    now,
    today,
    onOpen: () => setEditing({ mode: 'edit', app }),
    onMove: (to: ApplicationStatus) => void move(app, to),
    onDelete: () => void remove(app),
  });

  const newButton = (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => setEditing({ mode: 'new', status: 'to_apply' })}
    >
      <Plus size={15} aria-hidden />
      <span className="hide-mobile">Nova candidatura</span>
      <span className="hide-desktop">Nova</span>
    </button>
  );

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Candidaturas', to: '/candidaturas', icon: <Briefcase size={14} aria-hidden /> },
          { label: view === 'lista' ? 'Lista' : 'Quadro' },
        ]}
        actions={
          <>
            <div className="toggle" role="group" aria-label="Visualização">
              <button
                type="button"
                aria-pressed={view === 'lista'}
                onClick={() => setView('lista')}
              >
                <List size={14} aria-hidden />
                <span className="hide-mobile">Lista</span>
                <span className="sr-only hide-desktop">Lista</span>
              </button>
              <button
                type="button"
                aria-pressed={view === 'quadro'}
                onClick={() => setView('quadro')}
              >
                <KanbanIcon size={14} aria-hidden />
                <span className="hide-mobile">Quadro</span>
                <span className="sr-only hide-desktop">Quadro</span>
              </button>
            </div>
            {newButton}
          </>
        }
      />

      {ready && applications.length === 0 ? (
        <EmptyState
          icon={<Briefcase size={32} strokeWidth={1.5} aria-hidden />}
          title="Nenhuma candidatura ainda"
          action={newButton}
        >
          Cadastre as vagas que você quer aplicar e acompanhe cada etapa até o fim.
        </EmptyState>
      ) : (
        <>
          <div className="subbar">
            <label className="filter-input">
              <Search size={13} aria-hidden />
              <span className="sr-only">Filtrar candidaturas por texto</span>
              <input
                type="search"
                placeholder="Filtrar por empresa, vaga…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <FilterPill
              name="Tipo"
              allLabel="Todos os tipos"
              icon={<Tag size={13} aria-hidden />}
              options={APPLICATION_TYPES}
              labels={APPLICATION_TYPE_LABELS}
              selected={types}
              onChange={setTypes}
            />
            <FilterPill
              name="Fonte"
              allLabel="Todas as fontes"
              icon={<Globe size={13} aria-hidden />}
              options={APPLICATION_SOURCES}
              labels={APPLICATION_SOURCE_LABELS}
              selected={sources}
              onChange={setSources}
            />
            <div className="subbar-end">
              <span className="hide-mobile">
                {visible.length === applications.length
                  ? `${applications.length} ${applications.length === 1 ? 'candidatura' : 'candidaturas'}`
                  : `${visible.length} de ${applications.length}`}
              </span>
              <span
                className="progress"
                role="progressbar"
                aria-label="Meta diária de candidaturas"
                aria-valuenow={appliedToday}
                aria-valuemin={0}
                aria-valuemax={settings.dailyGoal}
              >
                <span style={{ width: `${goalPercent}%` }} />
              </span>
              <span>
                Hoje {appliedToday}/{settings.dailyGoal}
              </span>
            </div>
          </div>

          {view === 'quadro' ? (
            <div className="content">
              <Kanban
                label="Quadro de candidaturas"
                columns={COLUMNS}
                items={visible}
                getColumn={(app) => app.status}
                onMove={(app, to) => void move(app, to)}
                onAdd={(status) => setEditing({ mode: 'new', status })}
                addLabel="Nova candidatura"
                renderCard={(app) => <ApplicationCard {...viewProps(app)} />}
              />
            </div>
          ) : (
            <div>
              {APPLICATION_STATUSES.map((status) => {
                const list = visible.filter((a) => a.status === status);
                const isCollapsed = collapsed[status] ?? false;
                return (
                  <section key={status} aria-label={APPLICATION_STATUS_LABELS[status]}>
                    <button
                      type="button"
                      className="list-group-header"
                      aria-expanded={!isCollapsed}
                      onClick={() => setCollapsed((c) => ({ ...c, [status]: !isCollapsed }))}
                    >
                      <ChevronDown
                        size={14}
                        className="chevron"
                        style={{ transform: isCollapsed ? 'rotate(-90deg)' : undefined }}
                        aria-hidden
                      />
                      <StatusIcon kind={APPLICATION_STATUS_ICON[status]} />
                      {APPLICATION_STATUS_LABELS[status]}
                      <span className="count">{list.length}</span>
                    </button>
                    {!isCollapsed &&
                      (list.length === 0 ? (
                        <p className="list-empty">{EMPTY_LABELS[status]}</p>
                      ) : (
                        list.map((app) => <ApplicationRow key={app.id} {...viewProps(app)} />)
                      ))}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <ApplicationForm
        open={editing !== null}
        application={editing?.mode === 'edit' ? editing.app : undefined}
        defaults={editing?.mode === 'new' ? { status: editing.status } : undefined}
        onClose={closeEditor}
        onSubmit={save}
        onDelete={
          editing?.mode === 'edit'
            ? async () => {
                if (await remove(editing.app)) closeEditor();
              }
            : undefined
        }
      />

      <CloseReasonDialog
        open={closing !== null}
        company={closing?.company}
        onCancel={() => setClosing(null)}
        onConfirm={(reason) => {
          if (closing) void move(closing, 'closed', reason);
          setClosing(null);
        }}
      />
    </>
  );
}
