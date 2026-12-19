import { Briefcase, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Kanban, type KanbanColumn } from '../../components/Kanban';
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
import { ApplicationCard } from './ApplicationCard';
import { ApplicationForm } from './ApplicationForm';
import { CloseReasonSheet } from './CloseReasonSheet';

const EMPTY_LABELS: Record<ApplicationStatus, string> = {
  to_apply: 'Vagas que você quer aplicar.',
  applied: 'Candidaturas enviadas.',
  interview: 'Testes e entrevistas.',
  closed: 'Processos encerrados.',
};

const COLUMNS: KanbanColumn<ApplicationStatus>[] = APPLICATION_STATUSES.map((id) => ({
  id,
  label: APPLICATION_STATUS_LABELS[id],
  shortLabel: id === 'interview' ? 'Entrevista' : undefined,
  emptyLabel: EMPTY_LABELS[id],
}));

/** Ordem dentro da coluna: prazo mais próximo primeiro; depois, as mais recentes. */
function sortApplications(apps: Application[]): Application[] {
  const key = (a: Application) =>
    a.status === 'closed' || !a.deadlineDate
      ? '9999'
      : `${a.deadlineDate}${a.deadlineTime ?? '23:59'}`;
  return [...apps].sort(
    (a, b) => key(a).localeCompare(key(b)) || b.updatedAt.localeCompare(a.updatedAt),
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

type Editing = { mode: 'new' } | { mode: 'edit'; app: Application } | null;

export function ApplicationsPage() {
  const { store, applications, ready } = useData();
  const { now, today } = useToday();
  const confirm = useConfirm();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [sources, setSources] = useState<ApplicationSource[]>([]);
  const [types, setTypes] = useState<ApplicationType[]>([]);
  const [column, setColumn] = useState<ApplicationStatus>('to_apply');
  const [editing, setEditing] = useState<Editing>(null);
  const [closing, setClosing] = useState<Application | null>(null);

  const visible = useMemo(
    () => sortApplications(filterApplications(applications, { query, sources, types })),
    [applications, query, sources, types],
  );
  const hasFilters = query !== '' || sources.length > 0 || types.length > 0;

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
      message: `${app.company}: ${app.role}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await store.applications.remove(app.id);
    toast('Candidatura excluída');
    return true;
  };

  const save = async (fields: ApplicationFields) => {
    const current = editing?.mode === 'edit' ? editing.app : undefined;
    if (current) {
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
      const created = await store.applications.create(newApplication(fields, new Date()));
      setColumn(created.status);
      toast('Candidatura criada');
    }
    setEditing(null);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Candidaturas</h1>
          <p className="page-subtitle">
            {applications.length === 1 ? '1 candidatura' : `${applications.length} candidaturas`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing({ mode: 'new' })}
        >
          <Plus size={18} aria-hidden />
          Nova
        </button>
      </div>

      {ready && applications.length === 0 ? (
        <EmptyState
          icon={<Briefcase size={40} strokeWidth={1.5} aria-hidden />}
          title="Nenhuma candidatura ainda"
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setEditing({ mode: 'new' })}
            >
              <Plus size={18} aria-hidden />
              Adicionar candidatura
            </button>
          }
        >
          Cadastre as vagas que você quer aplicar e acompanhe cada etapa até o fim.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <label className="search">
              <Search size={16} aria-hidden />
              <span className="sr-only">Buscar candidaturas</span>
              <input
                className="input"
                type="search"
                placeholder="Buscar empresa, vaga, anotações"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {hasFilters && (
              <button
                type="button"
                className="btn btn-plain btn-sm"
                onClick={() => {
                  setQuery('');
                  setSources([]);
                  setTypes([]);
                }}
              >
                <X size={14} aria-hidden />
                Limpar filtros
              </button>
            )}
          </div>
          <div className="filters">
            <div className="chips" role="group" aria-label="Filtrar por tipo">
              {APPLICATION_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="chip"
                  aria-pressed={types.includes(t)}
                  onClick={() => setTypes((list) => toggle(list, t))}
                >
                  {APPLICATION_TYPE_LABELS[t]}
                </button>
              ))}
              <span className="chips-sep" aria-hidden />
              {APPLICATION_SOURCES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  aria-pressed={sources.includes(s)}
                  onClick={() => setSources((list) => toggle(list, s))}
                >
                  {APPLICATION_SOURCE_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          <Kanban
            label="Quadro de candidaturas"
            columns={COLUMNS}
            items={visible}
            getColumn={(app) => app.status}
            activeColumn={column}
            onActiveColumnChange={setColumn}
            onMove={(app, to) => void move(app, to)}
            renderCard={(app) => (
              <ApplicationCard
                app={app}
                now={now}
                today={today}
                onOpen={() => setEditing({ mode: 'edit', app })}
                onMove={(to) => void move(app, to)}
                onDelete={() => void remove(app)}
              />
            )}
          />
        </>
      )}

      <ApplicationForm
        open={editing !== null}
        application={editing?.mode === 'edit' ? editing.app : undefined}
        defaults={editing?.mode === 'new' ? { status: column } : undefined}
        onClose={() => setEditing(null)}
        onSubmit={save}
        onDelete={
          editing?.mode === 'edit'
            ? async () => {
                if (await remove(editing.app)) setEditing(null);
              }
            : undefined
        }
      />

      <CloseReasonSheet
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
