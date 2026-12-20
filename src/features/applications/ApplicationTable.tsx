import { ArrowDown, ArrowUp, FileText } from 'lucide-react';
import { useState } from 'react';
import { Menu } from '../../components/Menu';
import { Pagination } from '../../components/Pagination';
import { usePagination } from '../../components/usePagination';
import { StatusIcon } from '../../components/StatusIcon';
import { formatFullDate } from '../../domain/dates';
import {
  APPLICATION_SOURCE_LABELS,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  APPLICATION_TYPE_LABELS,
  WORK_MODEL_LABELS,
  type ApplicationStatus,
} from '../../domain/enums';
import type { Application } from '../../domain/types';
import { DeadlineChip } from './ApplicationCard';
import { APPLICATION_STATUS_ICON, TYPE_COLOR, WORK_MODEL_COLOR } from './presentation';

type SortKey = 'company' | 'status' | 'appliedDate' | 'deadline';
type SortDir = 'asc' | 'desc';

const SORT_LABELS: Record<SortKey, string> = {
  company: 'Empresa / vaga',
  status: 'Status',
  appliedDate: 'Candidatura',
  deadline: 'Prazo',
};

function compare(a: Application, b: Application, key: SortKey): number {
  switch (key) {
    case 'company':
      return a.company.localeCompare(b.company, 'pt-BR') || a.role.localeCompare(b.role, 'pt-BR');
    case 'status':
      return APPLICATION_STATUSES.indexOf(a.status) - APPLICATION_STATUSES.indexOf(b.status);
    case 'appliedDate':
      return (a.appliedDate ?? '').localeCompare(b.appliedDate ?? '');
    case 'deadline':
      return `${a.deadlineDate ?? ''}${a.deadlineTime ?? ''}`.localeCompare(
        `${b.deadlineDate ?? ''}${b.deadlineTime ?? ''}`,
      );
  }
}

/** Itens sem o valor (ex.: sem prazo) ficam sempre no fim. */
function isEmpty(app: Application, key: SortKey): boolean {
  if (key === 'appliedDate') return !app.appliedDate;
  if (key === 'deadline') return !app.deadlineDate;
  return false;
}

interface ApplicationTableProps {
  applications: Application[];
  now: Date;
  today: string;
  resumeNames: Map<string, string>;
  onOpen: (app: Application) => void;
  onMove: (app: Application, to: ApplicationStatus) => void;
  onDelete: (app: Application) => void;
  /** Muda quando os filtros mudam: a lista volta para a página 1. */
  resetKey?: string;
}

/** Lista simples em tabela, ordenável clicando no título da coluna. */
export function ApplicationTable({
  applications,
  now,
  today,
  resumeNames,
  onOpen,
  onMove,
  onDelete,
  resetKey = '',
}: ApplicationTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: 'appliedDate',
    dir: 'desc',
  });

  const rows = [...applications].sort((a, b) => {
    const emptyA = isEmpty(a, sort.key);
    const emptyB = isEmpty(b, sort.key);
    if (emptyA !== emptyB) return emptyA ? 1 : -1;
    const result = compare(a, b, sort.key);
    return (sort.dir === 'asc' ? result : -result) || b.updatedAt.localeCompare(a.updatedAt);
  });
  const paged = usePagination(rows, `${resetKey}|${sort.key}-${sort.dir}`);

  const header = (key: SortKey, className?: string) => {
    const active = sort.key === key;
    return (
      <th
        className={className}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        <button
          type="button"
          onClick={() =>
            setSort((s) =>
              s.key === key
                ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
                : { key, dir: key === 'company' || key === 'status' ? 'asc' : 'desc' },
            )
          }
        >
          {SORT_LABELS[key]}
          {active &&
            (sort.dir === 'asc' ? (
              <ArrowUp size={12} aria-hidden />
            ) : (
              <ArrowDown size={12} aria-hidden />
            ))}
        </button>
      </th>
    );
  };

  if (rows.length === 0) {
    return <p className="list-empty">Nenhuma candidatura com esses filtros.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {header('company')}
            {header('status')}
            <th className="col-optional">Tipo</th>
            <th className="col-optional">Modelo</th>
            <th className="col-optional">Fonte</th>
            {header('appliedDate', 'col-optional')}
            {header('deadline')}
            <th className="col-optional">Currículo</th>
            <th className="cell-actions">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {paged.items.map((app) => {
            const resumeName = app.resumeId ? resumeNames.get(app.resumeId) : undefined;
            return (
              <tr key={app.id} onClick={() => onOpen(app)}>
                <td className="cell-main">
                  <button
                    type="button"
                    className="sr-only"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(app);
                    }}
                  >
                    Abrir {app.company}, {app.role}
                  </button>
                  <div className="company">{app.company}</div>
                  <div className="role">{app.role}</div>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <Menu
                    label={`Mudar status de ${app.company}`}
                    align="start"
                    triggerClassName="status-chip"
                    trigger={
                      <>
                        <StatusIcon kind={APPLICATION_STATUS_ICON[app.status]} />
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </>
                    }
                    triggerProps={{
                      'aria-label': `Status: ${APPLICATION_STATUS_LABELS[app.status]}. Mudar`,
                    }}
                    items={APPLICATION_STATUSES.map((status) => ({
                      label: APPLICATION_STATUS_LABELS[status],
                      icon: <StatusIcon kind={APPLICATION_STATUS_ICON[status]} />,
                      checked: status === app.status,
                      onSelect: () => status !== app.status && onMove(app, status),
                    }))}
                  />
                </td>
                <td className="col-optional">
                  <span className="chip">
                    <span
                      className="dot"
                      style={{ '--dot': TYPE_COLOR[app.type] } as React.CSSProperties}
                    />
                    {APPLICATION_TYPE_LABELS[app.type]}
                  </span>
                </td>
                <td className="col-optional">
                  <span className="chip">
                    <span
                      className="dot"
                      style={{ '--dot': WORK_MODEL_COLOR[app.workModel] } as React.CSSProperties}
                    />
                    {WORK_MODEL_LABELS[app.workModel]}
                  </span>
                </td>
                <td className="col-optional">{APPLICATION_SOURCE_LABELS[app.source]}</td>
                <td className="col-optional">
                  {app.appliedDate ? (
                    formatFullDate(app.appliedDate)
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td>
                  {app.deadlineDate && app.status !== 'closed' ? (
                    <DeadlineChip app={app} now={now} today={today} />
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td className="col-optional">
                  {resumeName ? (
                    <span className="chip" title={resumeName}>
                      <FileText size={12} aria-hidden />
                      {resumeName.length > 18 ? `${resumeName.slice(0, 17)}…` : resumeName}
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td className="cell-actions" onClick={(e) => e.stopPropagation()}>
                  <Menu
                    label={`Ações de ${app.company}`}
                    items={[
                      { label: 'Abrir', onSelect: () => onOpen(app) },
                      ...(app.url
                        ? [
                            {
                              label: 'Abrir vaga',
                              onSelect: () => window.open(app.url, '_blank', 'noopener,noreferrer'),
                            },
                          ]
                        : []),
                      {
                        label: 'Excluir',
                        destructive: true,
                        separatorBefore: true,
                        onSelect: () => onDelete(app),
                      },
                    ]}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Pagination {...paged} onPage={paged.setPage} onSize={paged.setSize} noun="candidaturas" />
    </div>
  );
}
