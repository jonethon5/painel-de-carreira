import type { DeadlineItem } from './alerts';
import { addDaysToLocalDate } from './dates';

/** Opções de lembrete, em minutos antes do prazo. */
export const REMINDER_OPTIONS = [15, 60, 180, 1440, 2880] as const;

export const REMINDER_LABELS: Record<number, string> = {
  15: '15 minutos antes',
  60: '1 hora antes',
  180: '3 horas antes',
  1440: '1 dia antes',
  2880: '2 dias antes',
};

/** Prazos sem hora viram eventos de dia inteiro; os lembretes contam a partir das 9h. */
const ALL_DAY_REFERENCE_MINUTES = 9 * 60;

const KIND_LABELS: Record<DeadlineItem['kind'], string> = {
  application: 'Candidatura',
  phase: 'Fase do processo seletivo',
  task: 'Tarefa',
  assessment: 'Faculdade',
};

export interface IcsOptions {
  /** Minutos antes do prazo para cada lembrete. */
  reminders: readonly number[];
  now: Date;
}

/** Texto de um campo do .ics: escapa \, ; , e quebras de linha. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Quebra linhas com mais de 75 bytes, como pede o formato (sem cortar acentos ao meio). */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // A primeira linha tem 75 bytes; as seguintes começam com um espaço.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** 2026-12-19T13:00:00.000Z → 20261219T130000Z */
function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** 2026-12-19 → 20261219 */
function dateValue(localDate: string): string {
  return localDate.replace(/-/g, '');
}

/** Duração no formato do .ics: 90 → PT90M, -1440 → -PT1440M. */
function trigger(minutes: number): string {
  return `${minutes < 0 ? '-' : ''}PT${Math.abs(minutes)}M`;
}

function eventLines(item: DeadlineItem, options: IcsOptions): string[] {
  const allDay = item.time === undefined;
  const lines = [
    'BEGIN:VEVENT',
    `UID:${item.kind}-${item.id}@painel-de-carreira`,
    `DTSTAMP:${utcStamp(options.now)}`,
    `SUMMARY:${escapeIcsText(`Prazo: ${item.title}`)}`,
    `DESCRIPTION:${escapeIcsText(`${KIND_LABELS[item.kind]} no Painel de Carreira.`)}`,
  ];
  if (allDay) {
    lines.push(
      `DTSTART;VALUE=DATE:${dateValue(item.date)}`,
      `DTEND;VALUE=DATE:${dateValue(addDaysToLocalDate(item.date, 1))}`,
      'TRANSP:TRANSPARENT',
    );
  } else {
    lines.push(
      `DTSTART:${utcStamp(item.at)}`,
      `DTEND:${utcStamp(new Date(item.at.getTime() + 30 * 60_000))}`,
    );
  }
  for (const minutes of [...new Set(options.reminders)].sort((a, b) => b - a)) {
    // No dia inteiro, o lembrete é relativo às 9h do dia do prazo.
    const offset = allDay ? ALL_DAY_REFERENCE_MINUTES - minutes : -minutes;
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Prazo: ${item.title}`)}`,
      `TRIGGER:${trigger(offset)}`,
      'END:VALARM',
    );
  }
  lines.push('END:VEVENT');
  return lines;
}

/** Monta o arquivo .ics com os prazos, para importar no Google Agenda ou no calendário do celular. */
export function buildIcs(items: DeadlineItem[], options: IcsOptions): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Painel de Carreira//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Painel de Carreira',
    ...items.flatMap((item) => eventLines(item, options)),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Só o que ainda vai vencer, de hoje em diante (atrasados não ajudam no calendário). */
export function exportableDeadlines(items: DeadlineItem[], today: string): DeadlineItem[] {
  return items.filter((item) => item.date >= today);
}

export function icsFileName(today: string): string {
  return `painel-de-carreira-prazos-${today}.ics`;
}
