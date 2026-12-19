import type { CSSProperties } from 'react';
import { TOPIC_STATUS_LABELS, TOPIC_STATUSES } from '../../domain/enums';
import type { TrackProgress } from '../../domain/learning';

const SEGMENT_COLOR = {
  not_started: 'transparent',
  studying: 'var(--s-doing)',
  practicing: 'var(--s-review)',
  mastered: 'var(--s-done)',
} as const;

/** Barra empilhada: quanto da trilha está em cada etapa. */
export function ProgressBar({ progress }: { progress: TrackProgress }) {
  const label = TOPIC_STATUSES.filter((s) => progress.byStatus[s] > 0)
    .map((s) => `${progress.byStatus[s]} ${TOPIC_STATUS_LABELS[s].toLowerCase()}`)
    .join(', ');
  return (
    <span
      className="stack-bar"
      role="img"
      aria-label={progress.total ? `Progresso: ${label}` : 'Nenhum tópico ainda'}
    >
      {TOPIC_STATUSES.filter((s) => s !== 'not_started').map((status) =>
        progress.byStatus[status] > 0 ? (
          <span
            key={status}
            style={
              {
                width: `${(progress.byStatus[status] / progress.total) * 100}%`,
                '--seg': SEGMENT_COLOR[status],
              } as CSSProperties
            }
          />
        ) : null,
      )}
    </span>
  );
}
