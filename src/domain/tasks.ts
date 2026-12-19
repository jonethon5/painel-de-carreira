import { normalizeSearch } from './applications';
import { addDaysToLocalDate, daysBetween } from './dates';
import type { TaskStatus } from './enums';
import { taskFieldsSchema } from './schemas';
import type { EntityPatch, NewEntity, Task, TaskFields } from './types';

/** Validação do formulário: regras que dependem de mais de um campo. */
export const taskFormSchema = taskFieldsSchema.superRefine((value, ctx) => {
  if (value.dueTime && !value.dueDate) {
    ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'Informe a data de entrega' });
  }
  if (value.recurrence !== 'none' && !value.dueDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['dueDate'],
      message: 'Tarefas recorrentes precisam de data de entrega',
    });
  }
});

/** Monta uma tarefa nova a partir do formulário. */
export function newTask(fields: TaskFields, now: Date): NewEntity<Task> {
  return {
    ...fields,
    completedAt: fields.status === 'done' ? (fields.completedAt ?? now.toISOString()) : undefined,
  };
}

/** Alterações ao mudar o status: marca ou limpa a data de conclusão. */
export function taskStatusPatch(
  task: Pick<Task, 'status' | 'completedAt'>,
  next: TaskStatus,
  now: Date,
): EntityPatch<Task> {
  if (task.status === next) return {};
  if (next === 'done') return { status: next, completedAt: now.toISOString() };
  return { status: next, completedAt: undefined };
}

const RECURRENCE_STEP_DAYS = { daily: 1, weekly: 7 } as const;

/**
 * Próxima ocorrência de uma tarefa recorrente, gerada ao concluí-la.
 * A data avança a partir da data de entrega e nunca cai no passado.
 * Retorna `null` se a tarefa não repete ou se a próxima já foi gerada.
 */
export function nextOccurrence(task: Task, today: string): NewEntity<Task> | null {
  if (task.recurrence === 'none' || !task.dueDate || task.nextOccurrenceId) return null;
  const step = RECURRENCE_STEP_DAYS[task.recurrence];
  let dueDate = addDaysToLocalDate(task.dueDate, step);
  while (daysBetween(today, dueDate) < 0) {
    dueDate = addDaysToLocalDate(dueDate, step);
  }
  return {
    title: task.title,
    description: task.description,
    category: task.category,
    status: 'todo',
    dueDate,
    dueTime: task.dueTime,
    tags: [...task.tags],
    recurrence: task.recurrence,
    reviewOf: task.reviewOf,
    isDemo: task.isDemo,
  };
}

export const REVIEW_INTERVALS = [1, 3, 7] as const;

/** Tarefa de revisão criada por "Revisar depois", ligada à original. */
export function reviewTask(task: Task, days: number, today: string): NewEntity<Task> {
  return {
    title: `Revisar: ${task.title.replace(/^Revisar: /, '')}`,
    description: task.description,
    category: 'review',
    status: 'todo',
    dueDate: addDaysToLocalDate(today, days),
    tags: [...task.tags],
    recurrence: 'none',
    reviewOf: task.reviewOf ?? task.id,
    isDemo: task.isDemo,
  };
}

/** Converte "java, sql , java" em ["java", "sql"]. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input.split(',')) {
    const tag = raw.trim().slice(0, 40);
    const key = tag.toLocaleLowerCase('pt-BR');
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === 20) break;
  }
  return tags;
}

/** Resultado de mudar o status: o que gravar na tarefa e, se for o caso, a próxima ocorrência. */
export interface TaskStatusChange {
  patch: EntityPatch<Task>;
  next: NewEntity<Task> | null;
}

/**
 * Mudança de status completa. Ao concluir uma tarefa recorrente, já devolve a
 * próxima ocorrência para ser criada (uma vez só: reabrir e concluir de novo não duplica).
 */
export function planTaskStatusChange(
  task: Task,
  to: TaskStatus,
  now: Date,
  today: string,
): TaskStatusChange {
  const patch = taskStatusPatch(task, to, now);
  const next = to === 'done' && task.status !== 'done' ? nextOccurrence(task, today) : null;
  return { patch, next };
}

/** Dias que uma tarefa concluída continua visível no quadro. */
export const DONE_VISIBLE_DAYS = 7;

/**
 * No quadro, a coluna "Feito" mostra só o que foi concluído nos últimos dias,
 * para não crescer sem fim com as tarefas diárias. A lista mostra tudo.
 */
export function visibleOnBoard(task: Task, now: Date): boolean {
  if (task.status !== 'done' || !task.completedAt) return true;
  const limit = now.getTime() - DONE_VISIBLE_DAYS * 86_400_000;
  return new Date(task.completedAt).getTime() >= limit;
}

/** Texto que a busca considera. */
export function taskSearchText(task: Task): string {
  return [task.title, task.description, ...task.tags].filter(Boolean).join(' ');
}

export interface TaskFilters {
  query: string;
  categories: string[];
  statuses: string[];
}

export function filterTasks(tasks: Task[], filters: TaskFilters): Task[] {
  const query = normalizeSearch(filters.query);
  return tasks.filter((task) => {
    if (filters.categories.length && !filters.categories.includes(task.category)) return false;
    if (filters.statuses.length && !filters.statuses.includes(task.status)) return false;
    if (query && !normalizeSearch(taskSearchText(task)).includes(query)) return false;
    return true;
  });
}

/** Chave de ordenação pela entrega: sem data vai para o fim. */
export function taskDueKey(task: Pick<Task, 'dueDate' | 'dueTime'>): string {
  return task.dueDate ? `${task.dueDate}${task.dueTime ?? '23:59'}` : '9999';
}

/**
 * Ordem padrão: pendentes pela entrega mais próxima; concluídas no fim,
 * das mais recentes para as mais antigas.
 */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const doneA = a.status === 'done';
    const doneB = b.status === 'done';
    if (doneA !== doneB) return doneA ? 1 : -1;
    if (doneA) return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
    return taskDueKey(a).localeCompare(taskDueKey(b)) || b.updatedAt.localeCompare(a.updatedAt);
  });
}
