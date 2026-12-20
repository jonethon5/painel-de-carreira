import { formatDayMonth, formatWeekdayShort } from '../../domain/dates';
import type { DayCount } from '../../domain/dashboard';

interface WeekChartProps {
  days: DayCount[];
  goal: number;
  today: string;
}

function countLabel(n: number): string {
  return n === 1 ? '1 candidatura' : `${n} candidaturas`;
}

/**
 * Barras dos últimos dias com a linha da meta.
 * Uma série só: cor de destaque, sem legenda; o valor aparece ao passar o mouse
 * (ou focar) e fica fixo na barra de hoje. Há uma tabela para leitores de tela.
 */
export function WeekChart({ days, goal, today }: WeekChartProps) {
  const top = Math.max(goal, ...days.map((d) => d.count), 1);
  const goalPercent = (goal / top) * 100;

  return (
    <div className="week-chart">
      <div className="week-plot" aria-hidden>
        <span className="week-goal" style={{ bottom: `${goalPercent}%` }}>
          <span>meta {goal}</span>
        </span>
        {days.map((d) => {
          const isToday = d.date === today;
          return (
            <div
              key={d.date}
              className={`week-col${isToday ? ' is-today' : ''}`}
              title={`${formatDayMonth(d.date)}: ${countLabel(d.count)}`}
            >
              <span className="week-tip">{d.count}</span>
              <span
                className={`week-bar${d.count >= goal ? ' is-goal' : ''}`}
                style={{ height: `${(d.count / top) * 100}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="week-axis" aria-hidden>
        {days.map((d) => (
          <span key={d.date} className={d.date === today ? 'is-today' : undefined}>
            {d.date === today ? 'hoje' : formatWeekdayShort(d.date)}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>Candidaturas por dia nos últimos 7 dias, meta de {goal} por dia</caption>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Candidaturas</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{formatDayMonth(d.date)}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
