import { formatDayMonth, formatWeekdayDate } from '../../domain/dates';
import type { ReviewForecast } from '../../domain/learning';

function reviews(n: number): string {
  return n === 1 ? '1 revisão' : `${n} revisões`;
}

/**
 * Revisões previstas para os próximos dias, como a previsão do Anki:
 * mostra os picos antes de chegarem. Uma série só, valor ao passar o mouse.
 */
export function ReviewForecastChart({ forecast }: { forecast: ReviewForecast }) {
  const { overdue, days } = forecast;
  const top = Math.max(3, overdue, ...days.map((d) => d.count));
  const total = overdue + days.reduce((sum, d) => sum + d.count, 0);
  const peak = days.reduce<(typeof days)[number] | undefined>(
    (best, d) => (d.count > (best?.count ?? 0) ? d : best),
    undefined,
  );
  const columns = `repeat(${days.length + 1}, minmax(0, 1fr))`;

  return (
    <section className="dash-card">
      <h2 className="dash-card-title">
        Revisões nos próximos 30 dias
        <span className="muted">
          {total === 0
            ? 'nenhuma marcada'
            : peak && peak.count >= 2
              ? `pico: ${reviews(peak.count)} em ${formatDayMonth(peak.date)}`
              : `${reviews(total)} no total`}
        </span>
      </h2>
      <div className="forecast-body">
        <div
          className="week-plot forecast-plot"
          style={{ gridTemplateColumns: columns }}
          aria-hidden
        >
          <div className="week-col is-overdue" title={`Atrasadas: ${reviews(overdue)}`}>
            <span className="week-tip">{overdue}</span>
            <span className="week-bar" style={{ height: `${(overdue / top) * 100}%` }} />
          </div>
          {days.map((d, i) => (
            <div
              key={d.date}
              className={`week-col${i === 0 ? ' is-today' : ''}`}
              title={`${formatWeekdayDate(d.date)}: ${reviews(d.count)}`}
            >
              <span className="week-tip">{d.count}</span>
              <span className="week-bar" style={{ height: `${(d.count / top) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="week-axis" style={{ gridTemplateColumns: columns }} aria-hidden>
          <span className="is-late">atras.</span>
          {days.map((d, i) => (
            <span key={d.date} className={i === 0 ? 'is-today' : undefined}>
              {i === 0 ? 'hoje' : i % 7 === 0 ? formatDayMonth(d.date) : ''}
            </span>
          ))}
        </div>
      </div>
      <p className="sr-only">
        {overdue > 0 ? `${reviews(overdue)} atrasadas. ` : ''}
        {days
          .filter((d) => d.count > 0)
          .map((d) => `${formatDayMonth(d.date)}: ${reviews(d.count)}`)
          .join('; ') || 'Nenhuma revisão nos próximos 30 dias.'}
      </p>
    </section>
  );
}
