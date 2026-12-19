import type { StatusKind } from '../../components/StatusIcon';
import type { ApplicationStatus, ApplicationType, WorkModel } from '../../domain/enums';

export const APPLICATION_STATUS_ICON: Record<ApplicationStatus, StatusKind> = {
  to_apply: 'todo',
  applied: 'doing',
  interview: 'review',
  closed: 'closed',
};

export const TYPE_COLOR: Record<ApplicationType, string> = {
  internship: 'var(--c-blue)',
  junior: 'var(--c-purple)',
  other: 'var(--c-gray)',
};

export const WORK_MODEL_COLOR: Record<WorkModel, string> = {
  remote: 'var(--c-green)',
  hybrid: 'var(--c-yellow)',
  onsite: 'var(--c-orange)',
};
