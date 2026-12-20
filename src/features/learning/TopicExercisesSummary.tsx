import { ArrowRight, ClipboardCopy, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  exerciseStats,
  exerciseStatus,
  exerciseTitle,
  topicExercises,
} from '../../domain/exercises';
import { exercisePrompt, nextExercisePrompt } from '../../domain/learning';
import type { Topic, Track } from '../../domain/types';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { exercisePath, exercisesPath } from './presentation';
import { StudyTimer } from './StudyTimer';
import { useLearningActions } from './useLearningActions';

const SHOWN = 4;

/** "Mão na massa" no tópico: resumo dos exercícios e atalhos para a página deles. */
export function TopicExercisesSummary({
  topic,
  track,
}: {
  topic: Topic;
  track: Track | undefined;
}) {
  const actions = useLearningActions();
  const navigate = useNavigate();
  const list = topicExercises(topic);
  const stats = exerciseStats(list);
  // Os mais recentes primeiro: é onde você parou.
  const recent = list
    .map((exercise, index) => ({ exercise, index }))
    .sort((a, b) => (b.exercise.updatedAt ?? '').localeCompare(a.exercise.updatedAt ?? ''))
    .slice(0, SHOWN);

  const create = async () => {
    const id = await actions.addExercise(topic.id);
    if (id) navigate(exercisePath(topic.id, id));
  };

  return (
    <div className="topic-exercises">
      <div className="lesson-actions">
        <button type="button" className="btn btn-primary" onClick={() => void create()}>
          <Plus size={14} aria-hidden />
          Novo exercício
        </button>
        <button
          type="button"
          className="btn"
          onClick={() =>
            void actions.copyPrompt(
              list.length > 0 ? nextExercisePrompt(track, topic) : exercisePrompt(track, topic),
            )
          }
        >
          <ClipboardCopy size={14} aria-hidden />
          {list.length > 0 ? 'Copiar pedido de outro exercício' : 'Copiar pedido de exercício'}
        </button>
        <StudyTimer />
      </div>

      {list.length > 0 && (
        <>
          <p className="topic-exercises-stats">
            {stats.total} {stats.total === 1 ? 'exercício' : 'exercícios'} · {stats.alone} sem ajuda
            · {stats.help} com ajuda · {stats.trying + stats.todo} por terminar
          </p>
          <ul className="topic-exercises-list">
            {recent.map(({ exercise, index }) => (
              <li key={exercise.id}>
                <Link to={exercisePath(topic.id, exercise.id)}>
                  <DifficultyBadge difficulty={exercise.difficulty} />
                  <span className="exercise-name">{exerciseTitle(exercise, index)}</span>
                  <ExerciseStatusPill status={exerciseStatus(exercise)} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link className="btn btn-ghost topic-exercises-all" to={exercisesPath(topic.id)}>
        {list.length > 0
          ? `Ver todos os exercícios (${list.length})`
          : 'Abrir a página de exercícios'}
        <ArrowRight size={14} aria-hidden />
      </Link>
    </div>
  );
}
