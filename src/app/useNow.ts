import { useEffect, useState } from 'react';
import { toLocalDate } from '../domain/dates';

/**
 * Hora atual que se atualiza a cada minuto e ao voltar para o app,
 * para "hoje" e "atrasado" virarem sozinhos à meia-noite.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, intervalMs);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs]);
  return now;
}

export function useToday(): { now: Date; today: string } {
  const now = useNow();
  return { now, today: toLocalDate(now) };
}
