import type { StatusKind } from '../../components/StatusIcon';
import { formatShortDate } from '../../domain/dates';
import type { ProjectStatus } from '../../domain/enums';

export const projectsPath = '/projetos';
export const projectPath = (projectId: string) => `/projetos/${projectId}`;

/** Classe do chip de status. */
export const PROJECT_STATUS_CHIP: Record<ProjectStatus, string> = {
  active: 'chip chip-accent',
  idea: 'chip',
  paused: 'chip chip-warning',
  done: 'chip chip-success',
};

/** Ícone de status, no mesmo estilo dos tópicos e tarefas. */
export const PROJECT_STATUS_ICON: Record<ProjectStatus, StatusKind> = {
  idea: 'todo',
  active: 'doing',
  paused: 'review',
  done: 'done',
};

/** "Parado há 1 dia", "Mexido hoje". */
export function idleLabel(days: number): string {
  if (days === 0) return 'Mexido hoje';
  if (days === 1) return 'Mexido ontem';
  return `Parado há ${days} dias`;
}

/** "hoje", "ontem", "há 5 dias"; depois de 2 meses, a data. */
export function agoLabel(days: number, date: string, today: string): string {
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 60) return `há ${days} dias`;
  return `em ${formatShortDate(date, today)}`;
}
