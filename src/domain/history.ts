import type { CollegeData } from './alerts';
import type { CalendarColor } from './calendar';
import { deadlineInstant, toLocalDate } from './dates';
import type { Application, Task, Topic } from './types';

/** O que aconteceu num dia, para o histórico do calendário. */
export type HistoryKind =
  'task' | 'sent' | 'interview' | 'closed' | 'review' | 'mastered' | 'submitted';

export interface HistoryItem {
  kind: HistoryKind;
  /** Registro de origem (tarefa, candidatura, tópico ou avaliação). */
  id: string;
  title: string;
  date: string;
  /** Hora local em que aconteceu, quando se sabe. */
  time?: string;
  /** Feita ou entregue depois do prazo. */
  late: boolean;
  category: CalendarColor;
  disciplineId?: string;
}

export const HISTORY_LABELS: Record<HistoryKind, string> = {
  task: 'Tarefa feita',
  sent: 'Candidatura enviada',
  interview: 'Chamado para teste/entrevista',
  closed: 'Candidatura encerrada',
  review: 'Revisão feita',
  mastered: 'Tópico dominado',
  submitted: 'Entregue',
};

/** Rótulo do item, com o atraso quando houver: "Tarefa feita com atraso". */
export function historyLabel(item: Pick<HistoryItem, 'kind' | 'late'>): string {
  if (!item.late) return HISTORY_LABELS[item.kind];
  return item.kind === 'submitted'
    ? 'Entregue com atraso'
    : `${HISTORY_LABELS[item.kind]} com atraso`;
}

const pad = (n: number) => String(n).padStart(2, '0');

function fromInstant(iso: string): { date: string; time: string } {
  const at = new Date(iso);
  return { date: toLocalDate(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
}

export interface HistorySources {
  applications: Application[];
  tasks: Task[];
  topics: Topic[];
  college?: CollegeData;
}

/**
 * Tudo o que foi feito, no dia em que foi feito: tarefas concluídas, candidaturas
 * enviadas e respostas, revisões, tópicos dominados e entregas da faculdade.
 * As revisões guardam só a última de cada tópico.
 */
export function historyItems({
  applications,
  tasks,
  topics,
  college,
}: HistorySources): HistoryItem[] {
  const items: HistoryItem[] = [];

  for (const task of tasks) {
    if (task.status !== 'done' || !task.completedAt) continue;
    const done = fromInstant(task.completedAt);
    const late =
      task.dueDate !== undefined &&
      Date.parse(task.completedAt) > deadlineInstant(task.dueDate, task.dueTime).getTime();
    items.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      ...done,
      late,
      category: task.category,
    });
  }

  for (const app of applications) {
    const title = `${app.company}: ${app.role}`;
    if (app.appliedDate) {
      const late = app.deadlineDate !== undefined && app.appliedDate > app.deadlineDate;
      items.push({
        kind: 'sent',
        id: app.id,
        title,
        date: app.appliedDate,
        late,
        category: 'application',
      });
    }
    for (const change of app.statusHistory) {
      if (change.status !== 'interview' && change.status !== 'closed') continue;
      items.push({
        kind: change.status,
        id: app.id,
        title,
        ...fromInstant(change.at),
        late: false,
        category: 'application',
      });
    }
  }

  for (const topic of topics) {
    if (topic.lastReviewedAt) {
      items.push({
        kind: 'review',
        id: topic.id,
        title: topic.title,
        ...fromInstant(topic.lastReviewedAt),
        late: false,
        category: 'review',
      });
    }
    if (topic.masteredAt) {
      items.push({
        kind: 'mastered',
        id: topic.id,
        title: topic.title,
        ...fromInstant(topic.masteredAt),
        late: false,
        category: 'study',
      });
    }
  }

  if (college) {
    const names = new Map(college.disciplines.map((d) => [d.id, d.name]));
    for (const assessment of college.assessments) {
      const name = names.get(assessment.disciplineId);
      if (!name || !assessment.submittedDate) continue;
      items.push({
        kind: 'submitted',
        id: assessment.id,
        title: `${assessment.title} · ${name}`,
        date: assessment.submittedDate,
        late:
          assessment.closesDate !== undefined && assessment.submittedDate > assessment.closesDate,
        category: 'college',
        disciplineId: assessment.disciplineId,
      });
    }
  }

  return items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.time ?? '').localeCompare(b.time ?? '') ||
      a.title.localeCompare(b.title, 'pt-BR'),
  );
}

export function historyByDate(items: HistoryItem[]): Map<string, HistoryItem[]> {
  const map = new Map<string, HistoryItem[]>();
  for (const item of items) {
    const list = map.get(item.date);
    if (list) list.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}
