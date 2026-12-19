import { deadlineInstant } from './dates';

export type Urgency = 'overdue' | 'soon' | 'later';

const DAY_MS = 86_400_000;

/** Quão perto está um prazo: atrasado, nas próximas 24h ou mais tarde. */
export function deadlineUrgency(
  localDate: string,
  localTime: string | undefined,
  now: Date,
): Urgency {
  const diff = deadlineInstant(localDate, localTime).getTime() - now.getTime();
  if (diff < 0) return 'overdue';
  if (diff <= DAY_MS) return 'soon';
  return 'later';
}
