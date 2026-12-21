import { closesAt, isPending } from './college';
import { deadlineInstant, toLocalDate } from './dates';
import type { TaskCategory } from './enums';
import { phaseDates } from './phases';
import type { Application, Assessment, Discipline, Task } from './types';

/** Dados da faculdade que geram prazos. */
export interface CollegeData {
  disciplines: Discipline[];
  assessments: Assessment[];
}

/** Um prazo: candidatura, fase do processo, tarefa ou avaliação/trabalho da faculdade. */
export interface DeadlineItem {
  kind: 'application' | 'phase' | 'task' | 'assessment';
  id: string;
  title: string;
  date: string;
  time?: string;
  /** Instante em que vence (fim do dia quando não há hora). */
  at: Date;
  /** Categoria para cor; candidaturas usam 'application' e a faculdade 'college'. */
  category: TaskCategory | 'college';
  /** Disciplina, quando é da faculdade. */
  disciplineId?: string;
  /** Candidatura dona da fase. */
  applicationId?: string;
}

const HOUR_MS = 3_600_000;

/**
 * Prazos em aberto: tarefas não concluídas, candidaturas não encerradas e
 * avaliações/trabalhos pendentes de disciplinas não concluídas.
 */
export function openDeadlines(
  applications: Application[],
  tasks: Task[],
  college?: CollegeData,
  /** Avaliações expiradas não são mais prazo: a chance passou. */
  now: Date = new Date(),
): DeadlineItem[] {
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
  for (const app of applications) {
    for (const item of phaseDates(app)) {
      if (item.done) continue;
      items.push({
        kind: 'phase',
        id: item.key,
        title: item.title,
        date: item.date,
        time: item.time,
        at: deadlineInstant(item.date, item.time),
        category: 'application',
        applicationId: item.applicationId,
      });
    }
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
  if (college) {
    const active = new Map(
      college.disciplines.filter((d) => d.status !== 'done').map((d) => [d.id, d]),
    );
    for (const assessment of college.assessments) {
      const discipline = active.get(assessment.disciplineId);
      const at = closesAt(assessment);
      if (!discipline || !at || !assessment.closesDate || !isPending(assessment, now)) continue;
      items.push({
        kind: 'assessment',
        id: assessment.id,
        title: `${assessment.title} · ${discipline.name}`,
        date: assessment.closesDate,
        time: assessment.closesTime,
        at,
        category: 'college',
        disciplineId: discipline.id,
      });
    }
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

export function collectAlerts(
  applications: Application[],
  tasks: Task[],
  now: Date,
  college?: CollegeData,
): AlertSummary {
  const today = toLocalDate(now);
  const summary: AlertSummary = { overdue: [], today: [], next24h: [] };
  for (const item of openDeadlines(applications, tasks, college, now)) {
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
