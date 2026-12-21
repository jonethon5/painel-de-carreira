import { addMonths, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  addDaysToLocalDate,
  deadlineInstant,
  parseLocalDate,
  toLocalDate,
  weekDays,
} from './dates';
import type { CollegeData } from './alerts';
import { phaseDates } from './phases';
import { isRequired } from './college';
import type { TaskCategory } from './enums';
import type { Application, Task } from './types';

export type CalendarView = 'mes' | 'semana';

/** Cor do item: categoria da tarefa, 'application' para vagas e 'college' para a faculdade. */
export type CalendarColor = TaskCategory | 'college';

/**
 * Um item no calendário: prazo de candidatura, data ou prazo de uma fase do processo,
 * tarefa com data ou prazo da faculdade.
 */
export interface CalendarItem {
  kind: 'application' | 'phase' | 'task' | 'assessment';
  id: string;
  title: string;
  date: string;
  time?: string;
  category: CalendarColor;
  /** Tarefa concluída, candidatura encerrada ou avaliação entregue. */
  done: boolean;
  /** Ainda em aberto e o prazo já passou. */
  late: boolean;
  /** Prazo da faculdade que fechou sem entrega: não dá mais para fazer. */
  missed?: boolean;
  /** Disciplina, quando é da faculdade. */
  disciplineId?: string;
  /** Candidatura dona da fase. */
  applicationId?: string;
}

export interface CalendarOptions {
  /** Mostrar tarefas concluídas e candidaturas encerradas. */
  showDone: boolean;
  now: Date;
  college?: CollegeData;
}

/** Itens do calendário em ordem: por dia, sem hora antes (dia todo), depois por hora. */
export function calendarItems(
  applications: Application[],
  tasks: Task[],
  { showDone, now, college }: CalendarOptions,
): CalendarItem[] {
  const items: CalendarItem[] = [];
  const isLate = (done: boolean, date: string, time?: string) =>
    !done && deadlineInstant(date, time).getTime() < now.getTime();

  for (const app of applications) {
    if (!app.deadlineDate) continue;
    const done = app.status === 'closed';
    if (done && !showDone) continue;
    items.push({
      kind: 'application',
      id: app.id,
      title: `${app.company}: ${app.role}`,
      date: app.deadlineDate,
      time: app.deadlineTime,
      category: 'application',
      done,
      late: isLate(done, app.deadlineDate, app.deadlineTime),
    });
  }
  for (const app of applications) {
    for (const item of phaseDates(app)) {
      if (item.done && !showDone) continue;
      items.push({
        kind: 'phase',
        id: item.key,
        title: item.title,
        date: item.date,
        time: item.time,
        category: 'application',
        done: item.done,
        late: isLate(item.done, item.date, item.time),
        applicationId: item.applicationId,
      });
    }
  }
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const done = task.status === 'done';
    if (done && !showDone) continue;
    items.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      date: task.dueDate,
      time: task.dueTime,
      category: task.category,
      done,
      late: isLate(done, task.dueDate, task.dueTime),
    });
  }
  if (college) {
    const names = new Map(college.disciplines.map((d) => [d.id, d.name]));
    for (const assessment of college.assessments) {
      const name = names.get(assessment.disciplineId);
      // 2ª chamada, exame e recuperação só aparecem se você marcou que vai fazer.
      if (!name || !assessment.closesDate || !isRequired(assessment)) continue;
      const done = assessment.submittedDate !== undefined;
      if (done && !showDone) continue;
      items.push({
        kind: 'assessment',
        id: assessment.id,
        title: `${assessment.title} · ${name}`,
        date: assessment.closesDate,
        time: assessment.closesTime,
        category: 'college',
        done,
        late: isLate(done, assessment.closesDate, assessment.closesTime),
        missed: isLate(done, assessment.closesDate, assessment.closesTime),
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

/** Agrupa os itens por dia. */
export function itemsByDate(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const list = map.get(item.date);
    if (list) list.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}

/** Avança ou volta um mês ou uma semana a partir do dia de referência. */
export function shiftAnchor(anchor: string, view: CalendarView, step: number): string {
  if (view === 'semana') return addDaysToLocalDate(anchor, step * 7);
  return toLocalDate(addMonths(parseLocalDate(anchor), step));
}

/** Título do que está na tela: "dezembro de 2026" ou "14 a 20 de dez. de 2026". */
export function calendarTitle(anchor: string, view: CalendarView): string {
  if (view === 'mes') return format(parseLocalDate(anchor), "MMMM 'de' yyyy", { locale: ptBR });
  const days = weekDays(anchor);
  const start = parseLocalDate(days[0] ?? anchor);
  const end = parseLocalDate(days[6] ?? anchor);
  if (start.getFullYear() !== end.getFullYear()) {
    return `${format(start, "d 'de' MMM 'de' yyyy", { locale: ptBR })} a ${format(end, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${format(start, "d 'de' MMM", { locale: ptBR })} a ${format(end, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
  }
  return `${format(start, 'd')} a ${format(end, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
}
