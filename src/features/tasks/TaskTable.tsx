import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Menu } from '../../components/Menu';
import { Pagination } from '../../components/Pagination';
import { usePagination } from '../../components/usePagination';
import { RECURRENCE_LABELS, TASK_STATUSES, type TaskStatus } from '../../domain/enums';
import { taskDueKey } from '../../domain/tasks';
import type { Task } from '../../domain/types';
import { CategoryChip, TaskDueChip, TaskStatusMenu } from './TaskCard';
import { taskActionItems } from './taskMenuItems';

type SortKey = 'title' | 'status' | 'due';
type SortDir = 'asc' | 'desc';

const SORT_LABELS: Record<SortKey, string> = { title: 'Tarefa', status: 'Status', due: 'Entrega' };

function compare(a: Task, b: Task, key: SortKey): number {
  switch (key) {
    case 'title':
      return a.title.localeCompare(b.title, 'pt-BR');
    case 'status':
      return TASK_STATUSES.indexOf(a.status) - TASK_STATUSES.indexOf(b.status);
    case 'due':
      return taskDueKey(a).localeCompare(taskDueKey(b));
  }
}

interface TaskTableProps {
  tasks: Task[];
  now: Date;
  today: string;
  onOpen: (task: Task) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onReview: (task: Task, days: number) => void;
  onDelete: (task: Task) => void;
  /** Muda quando os filtros mudam: a lista volta para a página 1. */
  resetKey?: string;
}

/** Lista de tarefas em tabela. Sem ordenação escolhida, segue a ordem padrão (entrega). */
export function TaskTable({
  tasks,
  now,
  today,
  onOpen,
  onMove,
  onReview,
  onDelete,
  resetKey = '',
}: TaskTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

  const rows = sort
    ? [...tasks].sort((a, b) => {
        if (sort.key === 'due' && !a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1;
        const result = compare(a, b, sort.key);
        return (sort.dir === 'asc' ? result : -result) || b.updatedAt.localeCompare(a.updatedAt);
      })
    : tasks;
  const paged = usePagination(rows, `${resetKey}|${sort?.key ?? ''}-${sort?.dir ?? ''}`);

  const header = (key: SortKey, className?: string) => {
    const active = sort?.key === key;
    return (
      <th
        className={className}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        <button
          type="button"
          onClick={() =>
            setSort((s) =>
              s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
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
    return <p className="list-empty">Nenhuma tarefa com esses filtros.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {header('title')}
            {header('status')}
            <th className="col-optional">Categoria</th>
            {header('due')}
            <th className="col-optional">Repete</th>
            <th className="col-optional">Tags</th>
            <th className="cell-actions">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {paged.items.map((task) => {
            const props = {
              task,
              onOpen: () => onOpen(task),
              onMove: (to: TaskStatus) => onMove(task, to),
              onReview: (days: number) => onReview(task, days),
              onDelete: () => onDelete(task),
            };
            return (
              <tr
                key={task.id}
                data-done={task.status === 'done' || undefined}
                onClick={() => onOpen(task)}
              >
                <td className="cell-main">
                  <button
                    type="button"
                    className="sr-only"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(task);
                    }}
                  >
                    Abrir {task.title}
                  </button>
                  <div className="company">{task.title}</div>
                  {task.description && <div className="role desc">{task.description}</div>}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <TaskStatusMenu task={task} onMove={props.onMove} chip />
                </td>
                <td className="col-optional">
                  <CategoryChip task={task} />
                </td>
                <td>
                  {task.dueDate ? (
                    <TaskDueChip task={task} now={now} today={today} />
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td className="col-optional">
                  {task.recurrence === 'none' ? (
                    <span className="muted">—</span>
                  ) : (
                    RECURRENCE_LABELS[task.recurrence]
                  )}
                </td>
                <td className="col-optional">
                  {task.tags.length ? (
                    <span className="chips">
                      {task.tags.slice(0, 3).map((tag) => (
                        <span key={tag} className="chip">
                          #{tag}
                        </span>
                      ))}
                      {task.tags.length > 3 && (
                        <span className="muted">+{task.tags.length - 3}</span>
                      )}
                    </span>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td className="cell-actions" onClick={(e) => e.stopPropagation()}>
                  <Menu label={`Ações de ${task.title}`} items={taskActionItems(props)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Pagination {...paged} onPage={paged.setPage} onSize={paged.setSize} noun="tarefas" />
    </div>
  );
}
