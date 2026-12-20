import { CircleDot, Kanban as KanbanIcon, List, ListChecks, Plus, Search, Tag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { FilterPill } from '../../components/FilterPill';
import { Kanban, type KanbanColumn } from '../../components/Kanban';
import { Topbar } from '../../components/Topbar';
import { toLocalDate, weekStart } from '../../domain/dates';
import {
  TASK_CATEGORIES,
  TASK_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type TaskCategory,
  type TaskStatus,
} from '../../domain/enums';
import { DONE_VISIBLE_DAYS, filterTasks, sortTasks, visibleOnBoard } from '../../domain/tasks';
import type { Task } from '../../domain/types';
import { TaskCard } from './TaskCard';
import { TaskForm, type TaskFormState } from './TaskForm';
import { TaskTable } from './TaskTable';
import { TASK_STATUS_ICON } from './presentation';
import { useTaskActions } from './useTaskActions';

const EMPTY_LABELS: Record<TaskStatus, string> = {
  todo: 'Nada a fazer',
  doing: 'Nada em andamento',
  done: `Nada concluído nos últimos ${DONE_VISIBLE_DAYS} dias`,
};

const COLUMNS: KanbanColumn<TaskStatus>[] = TASK_STATUSES.map((id) => ({
  id,
  label: TASK_STATUS_LABELS[id],
  icon: TASK_STATUS_ICON[id],
  emptyLabel: EMPTY_LABELS[id],
}));

type Editing =
  { mode: 'new'; defaults: Partial<TaskFormState> } | { mode: 'edit'; task: Task } | null;
type View = 'quadro' | 'lista';

export function TasksPage() {
  const { tasks, ready } = useData();
  const { now, today } = useToday();
  const actions = useTaskActions();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('visao') === 'lista' ? 'lista' : 'quadro';

  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<TaskCategory[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);
  const [editingState, setEditing] = useState<Editing>(null);

  // Links vindos da busca (Ctrl+K) e do calendário: ?abrir=<id>, ?novo=1 e ?data=aaaa-mm-dd.
  const openId = params.get('abrir');
  const newDate = params.get('data');
  const fromUrl: Editing = openId
    ? (() => {
        const task = tasks.find((t) => t.id === openId);
        return task ? { mode: 'edit', task } : null;
      })()
    : params.get('novo')
      ? { mode: 'new', defaults: newDate ? { dueDate: newDate } : {} }
      : null;
  const editing = editingState ?? fromUrl;

  const closeEditor = () => {
    setEditing(null);
    if (fromUrl) {
      const next = new URLSearchParams(params);
      next.delete('abrir');
      next.delete('novo');
      next.delete('data');
      setParams(next, { replace: true });
    }
  };

  const visible = useMemo(
    () => sortTasks(filterTasks(tasks, { query, categories, statuses })),
    [tasks, query, categories, statuses],
  );
  const onBoard = useMemo(() => visible.filter((t) => visibleOnBoard(t, now)), [visible, now]);

  const monday = weekStart(today);
  const doneDays = tasks
    .filter((t) => t.status === 'done' && t.completedAt)
    .map((t) => toLocalDate(new Date(t.completedAt ?? '')));
  const doneToday = doneDays.filter((d) => d === today).length;
  const doneWeek = doneDays.filter((d) => d >= monday && d <= today).length;

  const setView = (next: View) => {
    const p = new URLSearchParams(params);
    p.set('visao', next);
    setParams(p, { replace: true });
  };

  const viewHandlers = (task: Task) => ({
    onOpen: () => setEditing({ mode: 'edit', task }),
    onMove: (to: TaskStatus) => void actions.move(task, to),
    onReview: (days: number) => void actions.reviewLater(task, days),
    onDelete: () => void actions.remove(task),
  });

  const editingTask = editing?.mode === 'edit' ? editing.task : undefined;
  const reviewOfTitle = editingTask?.reviewOf
    ? tasks.find((t) => t.id === editingTask.reviewOf)?.title
    : undefined;

  const newButton = (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => setEditing({ mode: 'new', defaults: {} })}
    >
      <Plus size={15} aria-hidden />
      <span className="hide-mobile">Nova tarefa</span>
      <span className="hide-desktop">Nova</span>
    </button>
  );

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Tarefas', to: '/tarefas', icon: <ListChecks size={14} aria-hidden /> },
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

      {ready && tasks.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={32} strokeWidth={1.5} aria-hidden />}
          title="Nenhuma tarefa ainda"
          action={newButton}
        >
          Organize estudos, exercícios e projetos. Tarefas que repetem criam a próxima sozinhas
          quando você conclui.
        </EmptyState>
      ) : (
        <>
          <div className="subbar">
            <label className="filter-input">
              <Search size={13} aria-hidden />
              <span className="sr-only">Filtrar tarefas por texto</span>
              <input
                type="search"
                placeholder="Filtrar por título, tag…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <FilterPill
              name="Status"
              allLabel="Todos os status"
              icon={<CircleDot size={13} aria-hidden />}
              options={TASK_STATUSES}
              labels={TASK_STATUS_LABELS}
              selected={statuses}
              onChange={setStatuses}
            />
            <FilterPill
              name="Categoria"
              allLabel="Todas as categorias"
              icon={<Tag size={13} aria-hidden />}
              options={TASK_CATEGORIES}
              labels={TASK_CATEGORY_LABELS}
              selected={categories}
              onChange={setCategories}
            />
            <div className="subbar-end">
              <span className="hide-mobile">
                {visible.length === tasks.length
                  ? `${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'}`
                  : `${visible.length} de ${tasks.length}`}
              </span>
              <span>
                Feitas hoje {doneToday} · semana {doneWeek}
              </span>
            </div>
          </div>

          {view === 'quadro' ? (
            <div className="content">
              <Kanban
                label="Quadro de tarefas"
                columns={statuses.length ? COLUMNS.filter((c) => statuses.includes(c.id)) : COLUMNS}
                items={onBoard}
                getColumn={(task) => task.status}
                onMove={(task, to) => void actions.move(task, to)}
                onAdd={(status) => setEditing({ mode: 'new', defaults: { status } })}
                addLabel="Nova tarefa"
                renderCard={(task) => (
                  <TaskCard task={task} now={now} today={today} {...viewHandlers(task)} />
                )}
              />
              {visible.length > onBoard.length && (
                <p className="board-note">
                  {visible.length - onBoard.length} concluídas há mais de {DONE_VISIBLE_DAYS} dias
                  estão só na{' '}
                  <button type="button" className="link-btn" onClick={() => setView('lista')}>
                    lista
                  </button>
                  .
                </p>
              )}
            </div>
          ) : (
            <TaskTable
              tasks={visible}
              resetKey={JSON.stringify([query, categories, statuses])}
              now={now}
              today={today}
              onOpen={(task) => setEditing({ mode: 'edit', task })}
              onMove={(task, to) => void actions.move(task, to)}
              onReview={(task, days) => void actions.reviewLater(task, days)}
              onDelete={(task) => void actions.remove(task)}
            />
          )}
        </>
      )}

      <TaskForm
        open={editing !== null}
        task={editingTask}
        reviewOfTitle={reviewOfTitle}
        defaults={editing?.mode === 'new' ? editing.defaults : undefined}
        onClose={closeEditor}
        onSubmit={async (fields) => {
          await actions.save(editingTask, fields);
          closeEditor();
        }}
        onDelete={
          editingTask
            ? async () => {
                if (await actions.remove(editingTask)) closeEditor();
              }
            : undefined
        }
      />
    </>
  );
}
