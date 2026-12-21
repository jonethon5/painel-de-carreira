import { ArrowRight, ClipboardCopy } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../../app/contexts';
import {
  exerciseCode,
  exerciseStats,
  exerciseStatus,
  nextExerciseNumber,
  topicExerciseList,
} from '../../domain/exercises';
import { exercisePrompt, nextExercisePrompt } from '../../domain/learning';
import type { Topic, Track } from '../../domain/types';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { QuickExerciseForm } from './QuickExerciseForm';
import { exercisePath, trackExercisesPath } from './presentation';
import { StudyTimer } from './StudyTimer';
import { useExerciseActions } from './useExerciseActions';
import { useLearningActions } from './useLearningActions';

/** "Mão na massa" no tópico: os exercícios que usaram ele e um atalho para criar outro. */
export function TopicExercisesSummary({
  topic,
  track,
}: {
  topic: Topic;
  track: Track | undefined;
}) {
  const { exercises } = useData();
  const { copyPrompt } = useLearningActions();
  const actions = useExerciseActions();
  const navigate = useNavigate();
  const list = topicExerciseList(exercises, topic.id);
  const stats = exerciseStats(list);

  return (
    <div className="topic-exercises">
      <QuickExerciseForm
        nextCode={exerciseCode({ number: nextExerciseNumber(exercises, topic.trackId) })}
        onCreate={async (fields) => {
          const created = await actions.createExercise(topic.trackId, {
            ...fields,
            topicIds: [topic.id],
          });
          navigate(exercisePath(created.id));
        }}
      />
      <div className="lesson-actions">
        <button
          type="button"
          className="btn"
          onClick={() =>
            void copyPrompt(
              list.length > 0
                ? nextExercisePrompt(track, topic, exercises)
                : exercisePrompt(track, topic),
            )
          }
        >
          <ClipboardCopy size={14} aria-hidden />
          {list.length > 0 ? 'Copiar pedido de outro exercício' : 'Copiar pedido de exercício'}
        </button>
        <StudyTimer />
      </div>

      {list.length > 0 ? (
        <>
          <p className="topic-exercises-stats">
            {stats.total} {stats.total === 1 ? 'exercício usou' : 'exercícios usaram'} este tópico ·{' '}
            {stats.alone} sozinho · {stats.help} com ajuda · {stats.trying + stats.todo} por
            terminar
          </p>
          <ul className="topic-exercises-list" aria-label="Exercícios que usaram este tópico">
            {list.map((exercise) => (
              <li key={exercise.id}>
                <Link to={exercisePath(exercise.id)}>
                  <span className="exercise-number">{exerciseCode(exercise)}</span>
                  <span className="exercise-name">{exercise.title}</span>
                  <DifficultyBadge difficulty={exercise.difficulty} />
                  <ExerciseStatusPill status={exerciseStatus(exercise)} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted topic-exercises-stats">
          Nenhum exercício usou este tópico ainda. Crie acima ou marque o tópico num exercício.
        </p>
      )}
      <Link className="btn btn-ghost topic-exercises-all" to={trackExercisesPath(topic.trackId)}>
        Todos os exercícios {track ? `de ${track.name}` : 'da trilha'}
        <ArrowRight size={14} aria-hidden />
      </Link>
    </div>
  );
}
