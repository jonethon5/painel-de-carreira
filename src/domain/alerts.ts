import { deadlineInstant, toLocalDate } from './dates';
import type { TaskCategory } from './enums';
import type { Application, Task } from './types';

/** Um prazo, venha de uma candidatura ou de uma tarefa. */
export interface DeadlineItem {
  kind: 'application' | 'task';
  id: string;
  title: string;
  date: string;
  time?: string;
  /** Instante em que vence (fim do dia quando não há hora). */
  at: Date;
  /** Categoria para cor no calendário; candidaturas usam 'application'. */
  category: TaskCategory;
}

const HOUR_MS = 3_600_000;

/** Prazos em aberto: tarefas não concluídas e candidaturas não encerradas. */
export function openDeadlines(applications: Application[], tasks: Task[]): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  for (const app of applications) {
    if (app.status === 'closed' || !app.deadlineDate) continue;
    items.push({
      kind: 'application',
      id: app.id,
      title: `${app.company}: ${app.role}`,
      date: app.deadlineDate,
      time: app.deadlineTime,
      at: deadlineInstant(app.deadlineDate, app.deadlineTime),
      category: 'application',
    });
  }
  for (const task of tasks) {
    if (task.status === 'done' || !task.dueDate) continue;
    items.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      date: task.dueDate,
      time: task.dueTime,
      at: deadlineInstant(task.dueDate, task.dueTime),
      category: task.category,
    });
  }
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export interface AlertSummary {
  /** Já venceram. */
  overdue: DeadlineItem[];
  /** Vencem hoje e ainda não venceram. */
  today: DeadlineItem[];
  /** Vencem nas próximas 24h, mas não hoje. */
  next24h: DeadlineItem[];
}

export function collectAlerts(applications: Application[], tasks: Task[], now: Date): AlertSummary {
  const today = toLocalDate(now);
  const summary: AlertSummary = { overdue: [], today: [], next24h: [] };
  for (const item of openDeadlines(applications, tasks)) {
    const diff = item.at.getTime() - now.getTime();
    if (diff < 0) summary.overdue.push(item);
    else if (item.date === today) summary.today.push(item);
    else if (diff <= 24 * HOUR_MS) summary.next24h.push(item);
  }
  return summary;
}

export function alertCount(summary: AlertSummary): number {
  return summary.overdue.length + summary.today.length + summary.next24h.length;
}

/** Prazos que vencem a partir de agora até `days` dias à frente. */
export function upcomingDeadlines(
  applications: Application[],
  tasks: Task[],
  now: Date,
  days: number,
): DeadlineItem[] {
  const limit = now.getTime() + days * 24 * HOUR_MS;
  return openDeadlines(applications, tasks).filter(
    (item) => item.at.getTime() >= now.getTime() && item.at.getTime() <= limit,
  );
}
