import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  isValid,
  parse,
  startOfWeek,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * Datas do domínio:
 * - "dia local" é uma string `yyyy-MM-dd` (sem fuso), como o usuário vê no calendário;
 * - "hora local" é `HH:mm`;
 * - instantes absolutos (createdAt etc.) são ISO em UTC.
 */

const LOCAL_DATE = 'yyyy-MM-dd';

/** Dia local de um instante. */
export function toLocalDate(date: Date): string {
  return format(date, LOCAL_DATE);
}

/** Meia-noite local do dia informado. */
export function parseLocalDate(localDate: string): Date {
  const date = parse(localDate, LOCAL_DATE, new Date(0));
  if (!isValid(date)) throw new Error(`Data inválida: ${localDate}`);
  return date;
}

export function addDaysToLocalDate(localDate: string, days: number): string {
  return toLocalDate(addDays(parseLocalDate(localDate), days));
}

/** Diferença em dias de calendário: `b - a`. */
export function daysBetween(a: string, b: string): number {
  return differenceInCalendarDays(parseLocalDate(b), parseLocalDate(a));
}

/**
 * Instante em que um prazo vence. Sem hora, vale o fim do dia (23:59:59.999),
 * então um prazo "só com data" só fica atrasado quando o dia acaba.
 */
export function deadlineInstant(localDate: string, localTime?: string): Date {
  const day = parseLocalDate(localDate);
  if (!localTime) return endOfDay(day);
  const [hours, minutes] = localTime.split(':').map(Number);
  const result = new Date(day);
  result.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return result;
}

/** Os últimos `n` dias terminando em `today`, do mais antigo ao mais recente. */
export function lastNDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDaysToLocalDate(today, i - (n - 1)));
}

/** Segunda-feira da semana do dia informado (semana brasileira começa na segunda). */
export function weekStart(localDate: string): string {
  return toLocalDate(startOfWeek(parseLocalDate(localDate), { weekStartsOn: 1 }));
}

/** Os 7 dias (segunda a domingo) da semana do dia informado. */
export function weekDays(localDate: string): string[] {
  const start = weekStart(localDate);
  return Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(start, i));
}

/**
 * Grade do mês para o calendário: semanas completas de segunda a domingo,
 * incluindo dias do mês anterior e do seguinte para fechar as linhas.
 */
export function monthGrid(year: number, monthIndex: number): string[][] {
  const first = toLocalDate(new Date(year, monthIndex, 1));
  const last = toLocalDate(new Date(year, monthIndex + 1, 0));
  const weeks: string[][] = [];
  let cursor = weekStart(first);
  while (daysBetween(cursor, last) >= 0) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(cursor, i)));
    cursor = addDaysToLocalDate(cursor, 7);
  }
  return weeks;
}

// ---------- Formatação para a interface (pt-BR) ----------

/** "19/12" */
export function formatDayMonth(localDate: string): string {
  return format(parseLocalDate(localDate), 'dd/MM');
}

/** "19/12" no ano de hoje; "21/08/2024" em outro ano. */
export function formatShortDate(localDate: string, today: string): string {
  return localDate.slice(0, 4) === today.slice(0, 4)
    ? formatDayMonth(localDate)
    : formatFullDate(localDate);
}

/** "19/12/2026" */
export function formatFullDate(localDate: string): string {
  return format(parseLocalDate(localDate), 'dd/MM/yyyy');
}

/** "sáb., 19 de dez." */
export function formatWeekdayDate(localDate: string): string {
  return format(parseLocalDate(localDate), "EEE, d 'de' MMM", { locale: ptBR });
}

/** "sáb" */
export function formatWeekdayShort(localDate: string): string {
  return format(parseLocalDate(localDate), 'EEEEEE', { locale: ptBR });
}

/** "dezembro de 2026" */
export function formatMonthYear(year: number, monthIndex: number): string {
  return format(new Date(year, monthIndex, 1), "MMMM 'de' yyyy", { locale: ptBR });
}

/** Rótulo relativo curto: "Hoje", "Amanhã", "Ontem" ou "19/12". */
export function formatRelativeDay(localDate: string, today: string): string {
  const diff = daysBetween(today, localDate);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff === -1) return 'Ontem';
  return formatDayMonth(localDate);
}

/** Prazo legível: "Hoje 14:30", "19/12" etc. */
export function formatDeadline(localDate: string, localTime: string | undefined, today: string) {
  const day = formatRelativeDay(localDate, today);
  return localTime ? `${day} ${localTime}` : day;
}
