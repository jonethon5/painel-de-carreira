import type { DeadlineItem } from './alerts';

const MINUTE_MS = 60_000;

export interface DueNotification {
  item: DeadlineItem;
  /** Chaves dos lembretes já alcançados, para marcar como avisados. */
  keys: string[];
}

/** Chave de um lembrete. Muda se o prazo mudar, para avisar de novo. */
export function reminderKey(item: DeadlineItem, minutes: number): string {
  return `${item.kind}:${item.id}:${item.at.toISOString()}:${minutes}`;
}

/**
 * Prazos que pedem aviso agora: algum lembrete já passou do horário, o prazo
 * ainda não venceu e esse lembrete ainda não foi avisado. Se o app ficou fechado
 * e vários lembretes passaram, sai um aviso só por prazo.
 */
export function dueNotifications(
  items: DeadlineItem[],
  reminders: readonly number[],
  now: Date,
  notified: ReadonlySet<string>,
): DueNotification[] {
  const due: DueNotification[] = [];
  for (const item of items) {
    const left = item.at.getTime() - now.getTime();
    if (left <= 0) continue;
    const reached = reminders.filter((minutes) => left <= minutes * MINUTE_MS);
    const keys = reached.map((minutes) => reminderKey(item, minutes));
    if (keys.length > 0 && keys.some((key) => !notified.has(key))) due.push({ item, keys });
  }
  return due;
}

/** Remove chaves de prazos que já passaram há mais de uma semana (a lista não cresce para sempre). */
export function pruneNotified(keys: Iterable<string>, now: Date): string[] {
  const limit = now.getTime() - 7 * 24 * 60 * MINUTE_MS;
  return [...keys].filter((key) => {
    const iso = key.split(':').slice(2, -1).join(':');
    const time = Date.parse(iso);
    return Number.isNaN(time) || time >= limit;
  });
}
