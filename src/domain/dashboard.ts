import { reachedInterview, wasApplied } from './applications';
import { addDaysToLocalDate, formatDeadline, formatWeekdayDate, lastNDays } from './dates';
import { type DeadlineItem, openDeadlines } from './alerts';
import { dueTopics } from './learning';
import type { Application, Task, Topic } from './types';

/** Candidaturas enviadas em cada dia. */
export interface DayCount {
  date: string;
  count: number;
}

function appliedByDay(applications: Application[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const app of applications) {
    if (!app.appliedDate) continue;
    counts.set(app.appliedDate, (counts.get(app.appliedDate) ?? 0) + 1);
  }
  return counts;
}

/** Os últimos `days` dias, do mais antigo até hoje, com quantas candidaturas foram enviadas. */
export function dailyApplications(
  applications: Application[],
  today: string,
  days = 7,
): DayCount[] {
  const counts = appliedByDay(applications);
  return lastNDays(today, days).map((date) => ({ date, count: counts.get(date) ?? 0 }));
}

export interface Streak {
  /** Dias seguidos com pelo menos uma candidatura. */
  days: number;
  /** Hoje já conta. Se for falso, a sequência vem até ontem e ainda pode continuar hoje. */
  includesToday: boolean;
}

/**
 * Sequência de dias com pelo menos uma candidatura enviada.
 * Um dia sem candidatura ainda não quebra a sequência enquanto for hoje.
 */
export function applicationStreak(applications: Application[], today: string): Streak {
  const counts = appliedByDay(applications);
  const includesToday = (counts.get(today) ?? 0) > 0;
  let day = includesToday ? today : addDaysToLocalDate(today, -1);
  let days = 0;
  while ((counts.get(day) ?? 0) > 0) {
    days += 1;
    day = addDaysToLocalDate(day, -1);
  }
  return { days, includesToday };
}

export interface Funnel {
  toApply: number;
  /** Já enviadas, em qualquer status. */
  sent: number;
  /** Chegaram a teste ou entrevista em algum momento. */
  interviews: number;
  /** Enviadas que ainda estão em andamento. */
  active: number;
  closed: number;
  /** Percentual das enviadas que chegaram a teste/entrevista (0 a 100). */
  interviewRate: number;
}

export function applicationFunnel(applications: Application[]): Funnel {
  const sent = applications.filter(wasApplied);
  const interviews = sent.filter(reachedInterview).length;
  return {
    toApply: applications.filter((a) => a.status === 'to_apply').length,
    sent: sent.length,
    interviews,
    active: applications.filter((a) => a.status === 'applied' || a.status === 'interview').length,
    closed: applications.filter((a) => a.status === 'closed').length,
    interviewRate: sent.length === 0 ? 0 : Math.round((interviews / sent.length) * 100),
  };
}

export interface TodayTasks {
  /** Tarefas com prazo hoje. */
  total: number;
  done: number;
  /** Não concluídas com prazo antes de hoje. */
  overdue: number;
}

export function todayTasks(tasks: Task[], today: string): TodayTasks {
  const dueToday = tasks.filter((t) => t.dueDate === today);
  return {
    total: dueToday.length,
    done: dueToday.filter((t) => t.status === 'done').length,
    overdue: tasks.filter(
      (t) => t.status !== 'done' && t.dueDate !== undefined && t.dueDate < today,
    ).length,
  };
}

/** Prazos para o painel: os atrasados e os que vencem nos próximos `days` dias. */
export function dashboardDeadlines(
  applications: Application[],
  tasks: Task[],
  now: Date,
  days = 7,
): DeadlineItem[] {
  const limit = now.getTime() + days * 86_400_000;
  return openDeadlines(applications, tasks).filter((item) => item.at.getTime() <= limit);
}

export interface SummaryInput {
  applications: Application[];
  tasks: Task[];
  topics: Topic[];
  dailyGoal: number;
  now: Date;
  today: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Texto do "Copiar resumo": o dia em poucas linhas, para colar onde quiser. */
export function buildSummary({
  applications,
  tasks,
  topics,
  dailyGoal,
  now,
  today,
}: SummaryInput): string {
  const week = dailyApplications(applications, today);
  const sentToday = week.at(-1)?.count ?? 0;
  const sentWeek = week.reduce((sum, d) => sum + d.count, 0);
  const streak = applicationStreak(applications, today);
  const funnel = applicationFunnel(applications);
  const deadlines = dashboardDeadlines(applications, tasks, now);
  const day = todayTasks(tasks, today);
  const mastered = topics.filter((t) => t.status === 'mastered').length;

  const lines = [
    `Painel de Carreira · ${formatWeekdayDate(today)}`,
    '',
    'Candidaturas',
    `- Hoje: ${sentToday} de ${dailyGoal} (meta)`,
    `- Últimos 7 dias: ${sentWeek}`,
    `- Sequência: ${plural(streak.days, 'dia seguido', 'dias seguidos')}`,
    `- Funil: ${funnel.sent} enviadas → ${funnel.interviews} ${funnel.interviews === 1 ? 'chegou' : 'chegaram'} a teste/entrevista (${funnel.interviewRate}%)`,
    '',
    'Prazos',
    ...(deadlines.length === 0
      ? ['- Nenhum nos próximos 7 dias']
      : deadlines.map((d) => {
          const late = d.at.getTime() < now.getTime() ? ' (atrasado)' : '';
          return `- ${formatDeadline(d.date, d.time, today)} · ${d.title}${late}`;
        })),
    '',
    `Tarefas de hoje: ${day.done} de ${day.total} feitas` +
      (day.overdue > 0 ? ` · ${plural(day.overdue, 'atrasada', 'atrasadas')}` : ''),
  ];

  if (topics.length > 0) {
    lines.push(
      '',
      'Aprendizado',
      `- Revisões para hoje: ${dueTopics(topics, today).length}`,
      `- Tópicos dominados: ${mastered} de ${topics.length}`,
    );
  }
  return lines.join('\n');
}
