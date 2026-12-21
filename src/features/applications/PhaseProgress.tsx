import { currentPhase, currentPhaseLabel } from '../../domain/phases';
import type { ApplicationPhase } from '../../domain/types';

/** "Fase atual: 2 de 4" com uma barra simples. Não aparece sem fases. */
export function PhaseProgress({
  phases,
  compact = false,
}: {
  phases: readonly ApplicationPhase[];
  compact?: boolean;
}) {
  const current = currentPhase(phases);
  const label = currentPhaseLabel(phases);
  if (!current || !label) return null;
  const title = current.phase ? `${label}: ${current.phase.name}` : label;
  return (
    <span className={compact ? 'phase-progress is-compact' : 'phase-progress'} title={title}>
      <span className="phase-progress-label">
        {label}
        {!compact && current.phase && (
          <span className="muted"> · {current.phase.name || 'Fase sem nome'}</span>
        )}
      </span>
      <span
        className="progress"
        role="progressbar"
        aria-label="Fases concluídas"
        aria-valuenow={current.passed}
        aria-valuemin={0}
        aria-valuemax={current.total}
        aria-valuetext={`${current.passed} de ${current.total} fases concluídas`}
      >
        <span style={{ width: `${Math.round((current.passed / current.total) * 100)}%` }} />
      </span>
    </span>
  );
}
