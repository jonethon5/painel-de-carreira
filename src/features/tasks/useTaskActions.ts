import { useConfirm, useData, useToast } from '../../app/contexts';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import { TASK_STATUS_LABELS, type TaskStatus } from '../../domain/enums';
import { newTask, planTaskStatusChange, reviewTask } from '../../domain/tasks';
import type { EntityPatch, Task, TaskFields } from '../../domain/types';

/** Ações de tarefa usadas pelo quadro, pela lista e pela janela de edição. */
export function useTaskActions() {
  const { store } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  /** Grava a mudança de status e, se a tarefa repete, cria a próxima ocorrência. */
  const applyStatus = async (task: Task, to: TaskStatus, extra: EntityPatch<Task> = {}) => {
    const now = new Date();
    const { patch, next } = planTaskStatusChange(task, to, now, toLocalDate(now));
    const created = next ? await store.tasks.create(next) : null;
    await store.tasks.update(task.id, {
      ...extra,
      ...patch,
      ...(created ? { nextOccurrenceId: created.id } : {}),
    });
    return created;
  };

  const move = async (task: Task, to: TaskStatus) => {
    const next = await applyStatus(task, to);
    toast(
      next?.dueDate
        ? `Feito! Próxima em ${formatDayMonth(next.dueDate)}`
        : `Movida para ${TASK_STATUS_LABELS[to]}`,
    );
  };

  const reviewLater = async (task: Task, days: number) => {
    const review = await store.tasks.create(reviewTask(task, days, toLocalDate(new Date())));
    toast(`Revisão marcada para ${review.dueDate ? formatDayMonth(review.dueDate) : 'depois'}`);
  };

  const remove = async (task: Task) => {
    const ok = await confirm({
      title: 'Excluir tarefa?',
      message: `${task.title}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await store.tasks.remove(task.id);
    toast('Tarefa excluída');
    return true;
  };

  /** Salva o formulário: cria, ou atualiza aplicando as regras de status. */
  const save = async (current: Task | undefined, fields: TaskFields) => {
    if (!current) {
      await store.tasks.create(newTask(fields, new Date()));
      toast('Tarefa criada');
      return;
    }
    if (fields.status === current.status) {
      await store.tasks.update(current.id, fields);
    } else {
      // A próxima ocorrência usa a data e a repetição já editadas.
      await applyStatus({ ...current, ...fields, status: current.status }, fields.status, fields);
    }
    toast('Tarefa salva');
  };

  return { move, reviewLater, remove, save };
}
