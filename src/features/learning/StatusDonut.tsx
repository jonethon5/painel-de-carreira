import { TOPIC_STATUS_LABELS, TOPIC_STATUSES } from '../../domain/enums';
import type { TrackProgress } from '../../domain/learning';

const STATUS_COLOR = {
  not_started: 'var(--s-todo)',
  studying: 'var(--s-doing)',
  practicing: 'var(--s-review)',
  mastered: 'var(--s-done)',
} as const;

/** Espaço entre as fatias, em unidades do círculo (de 100). */
const GAP = 1.2;

/** Rosca com quantos tópicos estão em cada etapa, e o percentual dominado no meio. */
export function StatusDonut({ progress }: { progress: TrackProgress }) {
  const { total, byStatus, percent } = progress;
  const present = TOPIC_STATUSES.filter((s) => byStatus[s] > 0);
  const gap = present.length > 1 ? GAP : 0;

  const sizes = present.map((status) => (byStatus[status] / total) * 100);
  const slices = present.map((status, i) => ({
    status,
    dash: Math.max((sizes[i] ?? 0) - gap, 0.5),
    offset: sizes.slice(0, i).reduce((sum, n) => sum + n, 0),
  }));

  return (
    <section className="dash-card">
      <h2 className="dash-card-title">
        Seus tópicos
        <span className="muted">{total} no total</span>
      </h2>
      {total === 0 ? (
        <p className="muted">Adicione tópicos numa trilha para ver o progresso.</p>
      ) : (
        <div className="donut-wrap">
          <svg viewBox="0 0 42 42" className="donut" aria-hidden>
            <circle className="donut-track" cx="21" cy="21" r="15.9155" pathLength="100" />
            {slices.map((s) => (
              <circle
                key={s.status}
                cx="21"
                cy="21"
                r="15.9155"
                pathLength="100"
                fill="none"
                stroke={STATUS_COLOR[s.status]}
                strokeWidth="5"
                strokeDasharray={`${s.dash} ${100 - s.dash}`}
                strokeDashoffset={25 - s.offset}
              >
                <title>
                  {TOPIC_STATUS_LABELS[s.status]}: {byStatus[s.status]}
                </title>
              </circle>
            ))}
            <text x="21" y="21" className="donut-value">
              {percent}%
            </text>
            <text x="21" y="27" className="donut-label">
              dominado
            </text>
          </svg>
          <ul className="donut-legend">
            {TOPIC_STATUSES.map((status) => (
              <li key={status}>
                <span className="dot" style={{ background: STATUS_COLOR[status] }} aria-hidden />
                <span>{TOPIC_STATUS_LABELS[status]}</span>
                <strong>{byStatus[status]}</strong>
                <span className="muted">{Math.round((byStatus[status] / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
