import { useEffect } from 'react';
import { useData } from '../../app/contexts';
import { openDeadlines } from '../../domain/alerts';
import { formatDeadline, toLocalDate } from '../../domain/dates';
import { dueNotifications, pruneNotified } from '../../domain/notifications';
import { notificationSupport, showNotification } from './browserNotifications';

const STORAGE_KEY = 'painel-avisos-enviados';
/** Mais do que isso de uma vez vira um aviso só, para não encher a tela. */
const MAX_SEPARATE = 3;

function readNotified(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((k) => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveNotified(keys: Iterable<string>, now: Date) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pruneNotified(keys, now)));
  } catch {
    // Sem espaço ou bloqueado: no pior caso, um aviso se repete.
  }
}

/**
 * Enquanto o app está aberto (mesmo em outra aba), avisa pelo navegador quando
 * chega a hora dos lembretes configurados. Com o app fechado, quem avisa é o .ics.
 */
export function useDeadlineNotifications(now: Date) {
  const { applications, tasks, disciplines, assessments, settings, ready } = useData();
  const enabled = ready && settings.notifications === true;
  const reminders = settings.icsReminders;

  useEffect(() => {
    if (!enabled || notificationSupport() !== 'granted') return;
    const notified = readNotified();
    const items = openDeadlines(applications, tasks, { disciplines, assessments }, now);
    const due = dueNotifications(items, reminders, now, notified);
    if (due.length === 0) return;

    const today = toLocalDate(now);
    if (due.length > MAX_SEPARATE) {
      void showNotification(`${due.length} prazos chegando`, {
        body: due
          .slice(0, 4)
          .map(({ item }) => `${formatDeadline(item.date, item.time, today)}: ${item.title}`)
          .join('\n'),
        tag: 'painel-prazos',
      });
    } else {
      for (const { item } of due) {
        void showNotification(
          `Prazo ${formatDeadline(item.date, item.time, today).toLowerCase()}`,
          {
            body: item.title,
            tag: `${item.kind}-${item.id}`,
          },
        );
      }
    }
    for (const { keys } of due) keys.forEach((key) => notified.add(key));
    saveNotified(notified, now);
  }, [enabled, reminders, applications, tasks, disciplines, assessments, now]);
}
