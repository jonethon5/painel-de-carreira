import { reachedInterview, wasApplied } from './applications';
import {
  addDaysToLocalDate,
  formatDeadline,
  formatFullDate,
  formatWeekdayDate,
  lastNDays,
  toLocalDate,
} from './dates';
import { type CollegeData, type DeadlineItem, openDeadlines } from './alerts';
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
  college?: CollegeData,
  days = 7,
): DeadlineItem[] {
  const limit = now.getTime() + days * 86_400_000;
  return openDeadlines(applications, tasks, college, now).filter(
    (item) => item.at.getTime() <= limit,
  );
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

// ---------- Período do painel ----------

export const PERIOD_PRESETS = ['today', 'yesterday', '7d', '15d', '30d', '90d'] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number] | 'custom';

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  today: 'Hoje',
  yesterday: 'Ontem',
  '7d': 'Últimos 7 dias',
  '15d': 'Últimos 15 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  custom: 'Personalizado',
};

/** Maior intervalo aceito no período personalizado. */
export const MAX_PERIOD_DAYS = 366;

export interface Period {
  preset: PeriodPreset;
  /** Primeiro dia, inclusive. */
  start: string;
  /** Último dia, inclusive. */
  end: string;
}

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PRESET_DAYS: Record<'7d' | '15d' | '30d' | '90d', number> = {
  '7d': 7,
  '15d': 15,
  '30d': 30,
  '90d': 90,
};

/**
 * Transforma a escolha do filtro em datas. O personalizado aceita as datas em qualquer ordem,
 * corta em {@link MAX_PERIOD_DAYS} dias e, se vier inválido, volta para os últimos 7 dias.
 */
export function resolvePeriod(
  preset: string | null | undefined,
  today: string,
  custom?: { start?: string | null; end?: string | null },
): Period {
  if (preset === 'today') return { preset, start: today, end: today };
  if (preset === 'yesterday') {
    const day = addDaysToLocalDate(today, -1);
    return { preset, start: day, end: day };
  }
  if (preset === 'custom' && custom?.start && custom.end) {
    if (LOCAL_DATE.test(custom.start) && LOCAL_DATE.test(custom.end)) {
      const [start, end] = [custom.start, custom.end].sort() as [string, string];
      const limit = addDaysToLocalDate(end, -(MAX_PERIOD_DAYS - 1));
      return { preset, start: start < limit ? limit : start, end };
    }
  }
  const key = preset && preset in PRESET_DAYS ? (preset as keyof typeof PRESET_DAYS) : '7d';
  return { preset: key, start: addDaysToLocalDate(today, -(PRESET_DAYS[key] - 1)), end: today };
}

/** Texto do período: o nome do atalho, ou as datas do personalizado. */
export function periodLabel(period: Period): string {
  if (period.preset !== 'custom') return PERIOD_LABELS[period.preset];
  return period.start === period.end
    ? formatFullDate(period.start)
    : `${formatFullDate(period.start)} a ${formatFullDate(period.end)}`;
}

/** Todos os dias do período, em ordem. */
export function periodDays(period: Period): string[] {
  const days: string[] = [];
  for (let day = period.start; day <= period.end; day = addDaysToLocalDate(day, 1)) {
    days.push(day);
  }
  return days;
}

/** Dia que conta para o período: o envio, ou o cadastro de quem ainda não foi enviada. */
export function applicationDate(app: Pick<Application, 'appliedDate' | 'createdAt'>): string {
  return app.appliedDate ?? toLocalDate(new Date(app.createdAt));
}

export function applicationsInPeriod(applications: Application[], period: Period): Application[] {
  return applications.filter((app) => {
    const date = applicationDate(app);
    return date >= period.start && date <= period.end;
  });
}

/** O que aconteceu em um dia, para a barra do gráfico e o seu detalhe. */
export interface DayDetail {
  date: string;
  /** Candidaturas enviadas no dia. */
  sent: Application[];
  tasksDone: number;
  reviews: number;
}

export function dailyDetails(
  applications: Application[],
  tasks: Task[],
  topics: Topic[],
  period: Period,
): DayDetail[] {
  const byDate = new Map<string, DayDetail>(
    periodDays(period).map((date) => [date, { date, sent: [], tasksDone: 0, reviews: 0 }]),
  );
  for (const app of applications) {
    if (app.appliedDate) byDate.get(app.appliedDate)?.sent.push(app);
  }
  for (const task of tasks) {
    if (task.status === 'done' && task.completedAt) {
      const detail = byDate.get(toLocalDate(new Date(task.completedAt)));
      if (detail) detail.tasksDone += 1;
    }
  }
  for (const topic of topics) {
    if (topic.lastReviewedAt) {
      const detail = byDate.get(toLocalDate(new Date(topic.lastReviewedAt)));
      if (detail) detail.reviews += 1;
    }
  }
  return [...byDate.values()];
}

/** Totais do período para os KPIs do Início. */
export interface PeriodTotals {
  days: number;
  sent: number;
  /** Meta diária vezes os dias do período. */
  goal: number;
  /** Dias com pelo menos uma candidatura enviada. */
  activeDays: number;
  tasksDone: number;
  reviews: number;
}

export function periodTotals(days: DayDetail[], dailyGoal: number): PeriodTotals {
  return {
    days: days.length,
    sent: days.reduce((sum, d) => sum + d.sent.length, 0),
    goal: dailyGoal * days.length,
    activeDays: days.filter((d) => d.sent.length > 0).length,
    tasksDone: days.reduce((sum, d) => sum + d.tasksDone, 0),
    reviews: days.reduce((sum, d) => sum + d.reviews, 0),
  };
}

/** Como o período entra numa frase: "hoje", "nos últimos 7 dias", "no período". */
export function periodPhrase(period: Period): string {
  if (period.preset === 'today') return 'hoje';
  if (period.preset === 'yesterday') return 'ontem';
  if (period.preset === 'custom') return 'no período';
  return `em ${periodDays(period).length} dias`;
}
