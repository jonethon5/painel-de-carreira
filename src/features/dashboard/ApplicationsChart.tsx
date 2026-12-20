import { useState } from 'react';
import type { DayDetail } from '../../domain/dashboard';
import { formatDayMonth, formatWeekdayDate, formatWeekdayShort } from '../../domain/dates';

interface ApplicationsChartProps {
  days: DayDetail[];
  goal: number;
  today: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Rótulos do eixo: dia da semana até 7 barras; senão, uma data a cada tanto. */
function axisLabel(days: DayDetail[], index: number, today: string): string {
  const day = days[index];
  if (!day) return '';
  if (day.date === today) return 'hoje';
  if (days.length <= 7) return formatWeekdayShort(day.date);
  const step = Math.ceil(days.length / 8);
  const fromEnd = days.length - 1 - index;
  return fromEnd % step === 0 && fromEnd >= step / 2 ? formatDayMonth(day.date) : '';
}

const MAX_NAMES = 4;

/**
 * Candidaturas enviadas por dia, com a linha da meta.
 * Ao passar o mouse (ou focar com o teclado) numa barra, abre o detalhe do dia:
 * as empresas, a meta, tarefas concluídas e revisões.
 */
export function ApplicationsChart({ days, goal, today }: ApplicationsChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(goal, ...days.map((d) => d.sent.length), 1);
  const goalPercent = (goal / top) * 100;
  const columns = `repeat(${days.length}, minmax(0, 1fr))`;
  const detail = active === null ? undefined : days[active];
  // Tooltip perto das bordas abre para dentro, para não sair do cartão.
  const anchor =
    active === null
      ? undefined
      : active < days.length * 0.25
        ? 'start'
        : active > days.length * 0.75
          ? 'end'
          : 'center';

  return (
    <div className="week-chart" onMouseLeave={() => setActive(null)}>
      <div className="week-plot" style={{ gridTemplateColumns: columns }}>
        <span className="week-goal" style={{ bottom: `${goalPercent}%` }} aria-hidden>
          <span>meta {goal}</span>
        </span>
        {days.map((d, i) => {
          const count = d.sent.length;
          return (
            <div
              key={d.date}
              className={`week-col${d.date === today ? ' is-today' : ''}${active === i ? ' is-active' : ''}`}
              tabIndex={0}
              aria-label={`${formatWeekdayDate(d.date)}: ${plural(count, 'candidatura', 'candidaturas')}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              {days.length <= 31 && (
                <span className="week-tip" aria-hidden>
                  {count}
                </span>
              )}
              <span
                className={`week-bar${count >= goal ? ' is-goal' : ''}`}
                style={{ height: `${(count / top) * 100}%` }}
              />
              {active === i && detail && (
                <div
                  className={`chart-tooltip anchor-${anchor}`}
                  role="tooltip"
                  style={{ bottom: `calc(${(count / top) * 100}% + 24px)` }}
                >
                  <strong>{formatWeekdayDate(detail.date)}</strong>
                  <span className="tooltip-row">
                    <span className="dot" style={{ background: 'var(--accent)' }} />
                    {plural(count, 'candidatura', 'candidaturas')}
                    <span className="muted">
                      {Math.round((count / goal) * 100)}% da meta de {goal}
                    </span>
                  </span>
                  {count > 0 && (
                    <ul className="tooltip-list">
                      {detail.sent.slice(0, MAX_NAMES).map((app) => (
                        <li key={app.id}>
                          {app.company} <span className="muted">· {app.role}</span>
                        </li>
                      ))}
                      {count > MAX_NAMES && <li className="muted">e mais {count - MAX_NAMES}</li>}
                    </ul>
                  )}
                  <span className="tooltip-foot">
                    {plural(detail.tasksDone, 'tarefa concluída', 'tarefas concluídas')} ·{' '}
                    {plural(detail.reviews, 'revisão', 'revisões')}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="week-axis" style={{ gridTemplateColumns: columns }} aria-hidden>
        {days.map((d, i) => (
          <span key={d.date} className={d.date === today ? 'is-today' : undefined}>
            {axisLabel(days, i, today)}
          </span>
        ))}
      </div>
    </div>
  );
}
