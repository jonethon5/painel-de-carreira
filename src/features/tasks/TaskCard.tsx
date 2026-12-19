import { CalendarClock, Repeat } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Menu } from '../../components/Menu';
import { StatusIcon } from '../../components/StatusIcon';
import { formatDeadline } from '../../domain/dates';
import { deadlineUrgency } from '../../domain/deadlines';
import {
  RECURRENCE_LABELS,
  TASK_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
} from '../../domain/enums';
import type { Task } from '../../domain/types';
import { CATEGORY_COLOR, TASK_STATUS_ICON } from './presentation';
import { taskActionItems, type TaskViewProps } from './taskMenuItems';

const URGENCY_CLASS = { overdue: 'chip-danger', soon: 'chip-warning', later: '' } as const;

export function TaskStatusMenu({
  task,
  onMove,
  chip = false,
}: Pick<TaskViewProps, 'task' | 'onMove'> & { chip?: boolean }) {
  const current = TASK_STATUS_LABELS[task.status];
  return (
    <Menu
      label={`Mover ${task.title}`}
      align="start"
      triggerClassName={chip ? 'status-chip' : 'icon-btn icon-btn-sm'}
      trigger={
        chip ? (
          <>
            <StatusIcon kind={TASK_STATUS_ICON[task.status]} />
            {current}
          </>
        ) : (
          <StatusIcon kind={TASK_STATUS_ICON[task.status]} />
        )
      }
      triggerProps={{ 'aria-label': `Status: ${current}. Mudar` }}
      items={TASK_STATUSES.map((status, index) => ({
        label: TASK_STATUS_LABELS[status],
        icon: <StatusIcon kind={TASK_STATUS_ICON[status]} />,
        checked: status === task.status,
        section: !chip && index === 0 ? 'Mover para' : undefined,
        onSelect: () => status !== task.status && onMove(status),
      }))}
    />
  );
}

export function TaskDueChip({ task, now, today }: Pick<TaskViewProps, 'task' | 'now' | 'today'>) {
  if (!task.dueDate) return null;
  const urgency =
    task.status === 'done' ? 'later' : deadlineUrgency(task.dueDate, task.dueTime, now);
  return (
    <span
      className={`chip chip-date ${URGENCY_CLASS[urgency]}`}
      title={urgency === 'overdue' ? 'Atrasada' : 'Entrega'}
    >
      <CalendarClock size={12} aria-hidden />
      {formatDeadline(task.dueDate, task.dueTime, today)}
    </span>
  );
}

export function CategoryChip({ task }: { task: Task }) {
  return (
    <span className="chip">
      <span className="dot" style={{ '--dot': CATEGORY_COLOR[task.category] } as CSSProperties} />
      {TASK_CATEGORY_LABELS[task.category]}
    </span>
  );
}

export function RecurrenceChip({ task }: { task: Task }) {
  if (task.recurrence === 'none') return null;
  return (
    <span className="chip" title={`Repete: ${RECURRENCE_LABELS[task.recurrence]}`}>
      <Repeat size={12} aria-hidden />
      {RECURRENCE_LABELS[task.recurrence]}
    </span>
  );
}

export function TaskCard(props: TaskViewProps) {
  const { task, onOpen } = props;
  return (
    <article className="card" data-done={task.status === 'done' || undefined}>
      <button
        type="button"
        className="card-open"
        onClick={onOpen}
        aria-label={`Abrir ${task.title}`}
      />
      <div className="card-kicker">
        <CategoryChip task={task} />
        <span className="end">
          <TaskDueChip {...props} />
        </span>
      </div>
      <h3 className="card-title">{task.title}</h3>
      {(task.tags.length > 0 || task.recurrence !== 'none') && (
        <div className="card-meta">
          <RecurrenceChip task={task} />
          {task.tags.map((tag) => (
            <span key={tag} className="chip">
              #{tag}
            </span>
          ))}
        </div>
      )}
      <div className="card-footer">
        <TaskStatusMenu task={task} onMove={props.onMove} />
        <span>{TASK_STATUS_LABELS[task.status]}</span>
        <span className="end">
          <Menu label={`Ações de ${task.title}`} items={taskActionItems(props)} />
        </span>
      </div>
    </article>
  );
}
