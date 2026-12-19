import { CalendarClock, ExternalLink, FileText, Pencil, Trash2 } from 'lucide-react';
import { Menu, type MenuItem } from '../../components/Menu';
import { StatusIcon } from '../../components/StatusIcon';
import { formatDayMonth, formatDeadline } from '../../domain/dates';
import { deadlineUrgency } from '../../domain/deadlines';
import {
  APPLICATION_SOURCE_LABELS,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  APPLICATION_TYPE_LABELS,
  CLOSE_REASON_LABELS,
  WORK_MODEL_LABELS,
  type ApplicationStatus,
} from '../../domain/enums';
import type { Application } from '../../domain/types';
import { APPLICATION_STATUS_ICON, TYPE_COLOR, WORK_MODEL_COLOR } from './presentation';

interface ApplicationViewProps {
  app: Application;
  now: Date;
  today: string;
  resumeName?: string;
  onOpen: () => void;
  onMove: (to: ApplicationStatus) => void;
  onDelete: () => void;
}

const URGENCY_CLASS = { overdue: 'chip-danger', soon: 'chip-warning', later: '' } as const;

/** Menu de mover pelo ícone de status (toque e teclado). */
export function StatusMenu({ app, onMove }: Pick<ApplicationViewProps, 'app' | 'onMove'>) {
  return (
    <Menu
      label={`Status: ${APPLICATION_STATUS_LABELS[app.status]}. Mover ${app.company}`}
      align="start"
      triggerClassName="icon-btn icon-btn-sm"
      trigger={<StatusIcon kind={APPLICATION_STATUS_ICON[app.status]} />}
      triggerProps={{ 'aria-label': `Status: ${APPLICATION_STATUS_LABELS[app.status]}. Mudar` }}
      items={APPLICATION_STATUSES.map((status, index) => ({
        label: APPLICATION_STATUS_LABELS[status],
        icon: <StatusIcon kind={APPLICATION_STATUS_ICON[status]} />,
        checked: status === app.status,
        section: index === 0 ? 'Mover para' : undefined,
        onSelect: () => status !== app.status && onMove(status),
      }))}
    />
  );
}

function actionItems({
  app,
  onOpen,
  onDelete,
}: Pick<ApplicationViewProps, 'app' | 'onOpen' | 'onDelete'>): MenuItem[] {
  return [
    { label: 'Editar', icon: <Pencil size={14} aria-hidden />, onSelect: onOpen },
    ...(app.url
      ? [
          {
            label: 'Abrir vaga',
            icon: <ExternalLink size={14} aria-hidden />,
            onSelect: () => window.open(app.url, '_blank', 'noopener,noreferrer'),
          },
        ]
      : []),
    {
      label: 'Excluir',
      icon: <Trash2 size={14} aria-hidden />,
      onSelect: onDelete,
      destructive: true,
      separatorBefore: true,
    },
  ];
}

export function DeadlineChip({
  app,
  now,
  today,
}: Pick<ApplicationViewProps, 'app' | 'now' | 'today'>) {
  if (!app.deadlineDate || app.status === 'closed') return null;
  const urgency = deadlineUrgency(app.deadlineDate, app.deadlineTime, now);
  return (
    <span
      className={`chip chip-date ${URGENCY_CLASS[urgency]}`}
      title={urgency === 'overdue' ? 'Prazo vencido' : 'Prazo'}
    >
      <CalendarClock size={12} aria-hidden />
      {formatDeadline(app.deadlineDate, app.deadlineTime, today)}
    </span>
  );
}

export function ApplicationChips({ app }: { app: Application }) {
  return (
    <>
      <span className="chip">
        <span className="dot" style={{ '--dot': TYPE_COLOR[app.type] } as React.CSSProperties} />
        {APPLICATION_TYPE_LABELS[app.type]}
      </span>
      <span className="chip">
        <span
          className="dot"
          style={{ '--dot': WORK_MODEL_COLOR[app.workModel] } as React.CSSProperties}
        />
        {WORK_MODEL_LABELS[app.workModel]}
      </span>
      <span className="chip">{APPLICATION_SOURCE_LABELS[app.source]}</span>
    </>
  );
}

export function ApplicationCard(props: ApplicationViewProps) {
  const { app, resumeName, onOpen } = props;
  return (
    <article className="card">
      <button
        type="button"
        className="card-open"
        onClick={onOpen}
        aria-label={`Abrir ${app.company}, ${app.role}`}
      />
      <div className="card-kicker">
        <span>{app.company}</span>
        <span className="end">
          <DeadlineChip {...props} />
        </span>
      </div>
      <h3 className="card-title">{app.role}</h3>
      <div className="card-meta">
        <ApplicationChips app={app} />
        {app.status === 'closed' && app.closeReason && (
          <span className="chip">{CLOSE_REASON_LABELS[app.closeReason]}</span>
        )}
      </div>
      <div className="card-footer">
        <StatusMenu {...props} />
        {app.appliedDate && app.status !== 'to_apply' && (
          <span>Aplicada {formatDayMonth(app.appliedDate)}</span>
        )}
        <span className="end">
          {resumeName && (
            <span className="chip" title={`Currículo: ${resumeName}`}>
              <FileText size={12} aria-hidden />
              CV
            </span>
          )}
          <Menu label={`Ações de ${app.company}`} items={actionItems(props)} />
        </span>
      </div>
    </article>
  );
}

export function ApplicationRow(props: ApplicationViewProps) {
  const { app, resumeName, onOpen } = props;
  return (
    <div className="list-row">
      <button
        type="button"
        className="card-open"
        onClick={onOpen}
        aria-label={`Abrir ${app.company}, ${app.role}`}
      />
      <span className="row-start">
        <StatusMenu {...props} />
      </span>
      <span className="row-title">
        <span className="muted">{app.company} · </span>
        {app.role}
      </span>
      <span className="row-end">
        <span className="hide-mobile" style={{ display: 'contents' }}>
          <ApplicationChips app={app} />
          {resumeName && (
            <span className="chip" title={`Currículo: ${resumeName}`}>
              <FileText size={12} aria-hidden />
              CV
            </span>
          )}
        </span>
        <DeadlineChip {...props} />
        <Menu label={`Ações de ${app.company}`} items={actionItems(props)} />
      </span>
    </div>
  );
}
