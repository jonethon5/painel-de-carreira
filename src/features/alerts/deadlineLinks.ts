import type { DeadlineItem } from '../../domain/alerts';

/** Onde abrir cada prazo. */
export function deadlineHref(item: DeadlineItem): string {
  if (item.kind === 'application') return `/candidaturas?abrir=${item.id}`;
  if (item.kind === 'assessment') return `/faculdade/${item.disciplineId ?? ''}`;
  return `/tarefas?abrir=${item.id}`;
}

export const DEADLINE_KIND_LABELS: Record<DeadlineItem['kind'], string> = {
  application: 'Vaga',
  task: 'Tarefa',
  assessment: 'Faculdade',
};
