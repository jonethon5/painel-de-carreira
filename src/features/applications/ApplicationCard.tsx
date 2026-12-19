import { ArrowRight, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { Menu, type MenuItem } from '../../components/Menu';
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

interface ApplicationCardProps {
  app: Application;
  now: Date;
  today: string;
  onOpen: () => void;
  onMove: (to: ApplicationStatus) => void;
  onDelete: () => void;
}

const URGENCY_CLASS = { overdue: 'tag-danger', soon: 'tag-warning', later: '' } as const;

export function ApplicationCard({
  app,
  now,
  today,
  onOpen,
  onMove,
  onDelete,
}: ApplicationCardProps) {
  const showDeadline = app.deadlineDate && app.status !== 'closed';
  const urgency = app.deadlineDate
    ? deadlineUrgency(app.deadlineDate, app.deadlineTime, now)
    : null;

  const items: MenuItem[] = [
    { label: 'Editar', icon: <Pencil size={16} aria-hidden />, onSelect: onOpen },
    ...(app.url
      ? [
          {
            label: 'Abrir vaga',
            icon: <ExternalLink size={16} aria-hidden />,
            onSelect: () => window.open(app.url, '_blank', 'noopener,noreferrer'),
          },
        ]
      : []),
    ...APPLICATION_STATUSES.filter((s) => s !== app.status).map((status, index) => ({
      label: APPLICATION_STATUS_LABELS[status],
      icon: <ArrowRight size={16} aria-hidden />,
      onSelect: () => onMove(status),
      section: index === 0 ? 'Mover para' : undefined,
      separatorBefore: index === 0,
    })),
    {
      label: 'Excluir',
      icon: <Trash2 size={16} aria-hidden />,
      onSelect: onDelete,
      destructive: true,
      separatorBefore: true,
    },
  ];

  return (
    <article className="card">
      <button
        type="button"
        className="card-open"
        onClick={onOpen}
        aria-label={`Abrir ${app.company}, ${app.role}`}
      />
      <div className="card-top">
        <h3 className="card-title">{app.company}</h3>
        <div className="card-actions">
          <Menu label={`Ações de ${app.company}`} items={items} />
        </div>
      </div>
      <p className="card-sub">{app.role}</p>
      <div className="meta">
        <span className="tag">{APPLICATION_TYPE_LABELS[app.type]}</span>
        <span className="tag">{WORK_MODEL_LABELS[app.workModel]}</span>
        <span className="tag">{APPLICATION_SOURCE_LABELS[app.source]}</span>
        {showDeadline && app.deadlineDate && urgency && (
          <span className={`tag ${URGENCY_CLASS[urgency]}`}>
            {urgency === 'overdue' ? 'Venceu ' : 'Prazo '}
            {formatDeadline(app.deadlineDate, app.deadlineTime, today)}
          </span>
        )}
        {app.status === 'closed' && app.closeReason && (
          <span className="tag">{CLOSE_REASON_LABELS[app.closeReason]}</span>
        )}
        {app.status !== 'to_apply' && app.appliedDate && (
          <span className="tag tag-plain">Aplicada {formatDayMonth(app.appliedDate)}</span>
        )}
      </div>
    </article>
  );
}
