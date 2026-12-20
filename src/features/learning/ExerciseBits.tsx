import { Check, CircleDashed, LoaderCircle, LifeBuoy } from 'lucide-react';
import {
  EXERCISE_DIFFICULTIES,
  EXERCISE_DIFFICULTY_LABELS,
  type ExerciseDifficulty,
} from '../../domain/enums';
import { EXERCISE_STATUS_LABELS, type ExerciseStatus } from '../../domain/exercises';

/** Nível do exercício (Fácil, Médio, Difícil) ou "Sem nível". */
export function DifficultyBadge({ difficulty }: { difficulty: ExerciseDifficulty | undefined }) {
  return (
    <span className="difficulty" data-level={difficulty ?? 'none'}>
      {difficulty ? EXERCISE_DIFFICULTY_LABELS[difficulty] : 'Sem nível'}
    </span>
  );
}

const STATUS_ICON = {
  new: CircleDashed,
  trying: LoaderCircle,
  help: LifeBuoy,
  alone: Check,
} as const;

export function ExerciseStatusPill({ status }: { status: ExerciseStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <span className="exercise-status" data-status={status}>
      <Icon size={12} aria-hidden />
      {EXERCISE_STATUS_LABELS[status]}
    </span>
  );
}

/** Escolhe o nível; clicar no escolhido tira o nível. */
export function DifficultyPicker({
  value,
  onChange,
}: {
  value: ExerciseDifficulty | undefined;
  onChange: (value: ExerciseDifficulty | undefined) => void;
}) {
  return (
    <div className="toggle difficulty-picker" role="group" aria-label="Nível">
      {EXERCISE_DIFFICULTIES.map((level) => (
        <button
          key={level}
          type="button"
          data-level={level}
          aria-pressed={value === level}
          onClick={() => onChange(value === level ? undefined : level)}
        >
          {EXERCISE_DIFFICULTY_LABELS[level]}
        </button>
      ))}
    </div>
  );
}
