import { closesAt, deadlineTone } from '../../domain/college';
import { formatDayMonth } from '../../domain/dates';
import { ASSESSMENT_CALL_LABELS, ASSESSMENT_TYPE_LABELS } from '../../domain/enums';
import type { Assessment } from '../../domain/types';

export const TONE_CLASS = {
  critical: 'chip-danger',
  warning: 'chip-warning',
  ok: 'chip-success',
} as const;

/** Cor do prazo para listas: classe do chip. */
export function toneClass(item: Assessment, now: Date): string {
  const closes = closesAt(item);
  return closes ? TONE_CLASS[deadlineTone(closes, now)] : '';
}

/** "Prova Objetiva · 2ª chamada" (a regular não aparece, é o comum). */
export function assessmentKindLabel(item: Assessment): string {
  const type = ASSESSMENT_TYPE_LABELS[item.type];
  return item.call && item.call !== 'regular' && item.call !== item.type
    ? `${type} · ${ASSESSMENT_CALL_LABELS[item.call]}`
    : type;
}

/** "30/11 a 18/01 22:00", "até 18/01", "a partir de 04/01" ou "sem data". */
export function windowLabel(item: Assessment): string {
  const closes = item.closesDate
    ? `${formatDayMonth(item.closesDate)}${item.closesTime ? ` ${item.closesTime}` : ''}`
    : undefined;
  const opens = item.opensDate ? formatDayMonth(item.opensDate) : undefined;
  if (opens && closes) return `${opens} a ${closes}`;
  if (closes) return `até ${closes}`;
  if (opens) return `a partir de ${opens}`;
  return 'sem data';
}

/** Nota com uma casa decimal só quando precisa: "100", "87,5". */
export function formatGrade(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
