import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { MenuItem } from '../../components/Menu';
import type { TaskStatus } from '../../domain/enums';
import { REVIEW_INTERVALS } from '../../domain/tasks';
import type { Task } from '../../domain/types';

export interface TaskViewProps {
  task: Task;
  now: Date;
  today: string;
  onOpen: () => void;
  onMove: (to: TaskStatus) => void;
  onReview: (days: number) => void;
  onDelete: () => void;
}

/** Ações do menu "…": editar, concluir, revisar depois e excluir. */
export function taskActionItems({
  task,
  onOpen,
  onMove,
  onReview,
  onDelete,
}: Pick<TaskViewProps, 'task' | 'onOpen' | 'onMove' | 'onReview' | 'onDelete'>): MenuItem[] {
  return [
    { label: 'Editar', icon: <Pencil size={14} aria-hidden />, onSelect: onOpen },
    task.status === 'done'
      ? {
          label: 'Reabrir',
          icon: <RotateCcw size={14} aria-hidden />,
          onSelect: () => onMove('todo'),
        }
      : {
          label: 'Concluir',
          icon: <Check size={14} aria-hidden />,
          onSelect: () => onMove('done'),
        },
    ...REVIEW_INTERVALS.map((days, index) => ({
      label: days === 1 ? 'Amanhã' : `Em ${days} dias`,
      section: index === 0 ? 'Revisar depois' : undefined,
      separatorBefore: index === 0,
      onSelect: () => onReview(days),
    })),
    {
      label: 'Excluir',
      icon: <Trash2 size={14} aria-hidden />,
      onSelect: onDelete,
      destructive: true,
      separatorBefore: true,
    },
  ];
}
