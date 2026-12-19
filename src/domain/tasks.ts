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
