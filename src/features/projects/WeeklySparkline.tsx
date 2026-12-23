import { formatShortDate } from '../../domain/dates';
import type { WeekCommits } from '../../domain/projects';

const plural = (n: number) => `${n} commit${n === 1 ? '' : 's'}`;

/** Barrinhas com os commits de cada semana; a da direita é a semana atual. */
export function WeeklySparkline({ weeks, today }: { weeks: WeekCommits[]; today: string }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  return (
    <div
      className="sparkline"
      role="img"
      aria-label={`${plural(total)} nas últimas ${weeks.length} semanas`}
    >
      {weeks.map((w) => (
        <span
          key={w.week}
          className="sparkline-bar"
          data-empty={w.count === 0 || undefined}
          style={{ height: w.count === 0 ? undefined : `${Math.max(12, (w.count / max) * 100)}%` }}
          title={`Semana de ${formatShortDate(w.week, today)}: ${plural(w.count)}`}
        />
      ))}
    </div>
  );
}
