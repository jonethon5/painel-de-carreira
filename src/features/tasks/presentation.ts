import type { StatusKind } from '../../components/StatusIcon';
import type { TaskCategory, TaskStatus } from '../../domain/enums';

export const TASK_STATUS_ICON: Record<TaskStatus, StatusKind> = {
  todo: 'todo',
  doing: 'doing',
  done: 'done',
};

export const CATEGORY_COLOR: Record<TaskCategory, string> = {
  study: 'var(--c-blue)',
  exercise: 'var(--c-purple)',
  review: 'var(--c-yellow)',
  project: 'var(--c-green)',
  application: 'var(--c-pink)',
  other: 'var(--c-gray)',
};
