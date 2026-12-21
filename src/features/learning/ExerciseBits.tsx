import { Check, CircleDashed, LoaderCircle, LifeBuoy } from 'lucide-react';
import {
  EXERCISE_DIFFICULTIES,
  EXERCISE_DIFFICULTY_LABELS,
  type ExerciseDifficulty,
} from '../../domain/enums';
import { EXERCISE_STATUS_LABELS, type ExerciseStatus } from '../../domain/exercises';

/** Dificuldade do exercício (Fácil, Média, Difícil) ou "Sem dificuldade". */
export function DifficultyBadge({ difficulty }: { difficulty: ExerciseDifficulty | undefined }) {
  return (
    <span className="difficulty" data-level={difficulty ?? 'none'}>
      {difficulty ? EXERCISE_DIFFICULTY_LABELS[difficulty] : 'Sem dificuldade'}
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

/** Escolhe a dificuldade; clicar na escolhida tira, a não ser que seja obrigatória. */
export function DifficultyPicker({
  value,
  onChange,
  required = false,
}: {
  value: ExerciseDifficulty | undefined;
  onChange: (value: ExerciseDifficulty | undefined) => void;
  required?: boolean;
}) {
  return (
    <div className="toggle difficulty-picker" role="group" aria-label="Dificuldade">
      {EXERCISE_DIFFICULTIES.map((level) => (
        <button
          key={level}
          type="button"
          data-level={level}
          aria-pressed={value === level}
          onClick={() => onChange(value === level && !required ? undefined : level)}
        >
          {EXERCISE_DIFFICULTY_LABELS[level]}
        </button>
      ))}
    </div>
  );
}
