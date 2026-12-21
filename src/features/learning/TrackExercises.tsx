import { Code2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import {
  exerciseCode,
  exerciseStats,
  exerciseStatus,
  nextExerciseNumber,
  trackExercises,
  type ExerciseStatus,
} from '../../domain/exercises';
import type { Track } from '../../domain/types';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { QuickExerciseForm } from './QuickExerciseForm';
import { exercisePath } from './presentation';
import { useExerciseActions } from './useExerciseActions';

type Filter = 'all' | 'todo' | 'trying' | 'solved';

const FILTERS: { value: Filter; label: string; match: (s: ExerciseStatus) => boolean }[] = [
  { value: 'all', label: 'Todos', match: () => true },
  { value: 'todo', label: 'Para fazer', match: (s) => s === 'new' },
  { value: 'trying', label: 'Em andamento', match: (s) => s === 'trying' },
  { value: 'solved', label: 'Resolvidos', match: (s) => s === 'alone' || s === 'help' },
];

/** Aba "Exercícios" da trilha: todos os exercícios em ordem (d01, d02…). */
export function TrackExercises({ track }: { track: Track }) {
  const { exercises, topics } = useData();
  const actions = useExerciseActions();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const list = trackExercises(exercises, track.id);
  const stats = exerciseStats(list);
  const topicTitle = new Map(topics.map((t) => [t.id, t.title]));
  const active = FILTERS.find((f) => f.value === filter);
  const shown = list.filter((e) => !active || active.match(exerciseStatus(e)));

  return (
    <div className="track-exercises">
      <QuickExerciseForm
        nextCode={exerciseCode({ number: nextExerciseNumber(exercises, track.id) })}
        onCreate={async (fields) => {
          const created = await actions.createExercise(track.id, fields);
          navigate(exercisePath(created.id));
        }}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={<Code2 size={32} strokeWidth={1.5} aria-hidden />}
          title="Nenhum exercício ainda"
        >
          Dê um título e a dificuldade acima. Depois, no exercício, marque os tópicos que ele usou.
        </EmptyState>
      ) : (
        <>
          <div className="track-exercises-bar">
            <div className="toggle exercises-filter" role="group" aria-label="Filtrar">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}{' '}
                  <span className="muted">
                    {list.filter((e) => f.match(exerciseStatus(e))).length}
                  </span>
                </button>
              ))}
            </div>
            <p className="exercises-summary">
              {stats.total} {stats.total === 1 ? 'exercício' : 'exercícios'} · {stats.alone} sozinho
              · {stats.help} com ajuda
            </p>
          </div>

          <ol className="exercise-rows" aria-label={`Exercícios de ${track.name}`}>
            {shown.map((exercise) => {
              const names = exercise.topicIds
                .map((id) => topicTitle.get(id))
                .filter((name): name is string => Boolean(name));
              return (
                <li key={exercise.id}>
                  <Link className="exercise-row" to={exercisePath(exercise.id)}>
                    <span className="exercise-code">{exerciseCode(exercise)}</span>
                    <span className="exercise-row-main">
                      <span className="exercise-name">{exercise.title}</span>
                      {names.length > 0 && (
                        <span className="exercise-row-topics">{names.join(' · ')}</span>
                      )}
                    </span>
                    <DifficultyBadge difficulty={exercise.difficulty} />
                    <ExerciseStatusPill status={exerciseStatus(exercise)} />
                  </Link>
                </li>
              );
            })}
          </ol>
          {shown.length === 0 && <p className="muted exercises-none">Nada neste filtro.</p>}
        </>
      )}
    </div>
  );
}
