import { Navigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { exercisePath, trackExercisesPath } from './presentation';

/** Endereço antigo da lista de exercícios do tópico: vai para a aba da trilha. */
export function OldTopicExercisesRedirect() {
  const { topicId } = useParams();
  const { topics, ready } = useData();
  if (!ready) return null;
  const topic = topics.find((t) => t.id === topicId);
  return <Navigate to={topic ? trackExercisesPath(topic.trackId) : '/aprendizado'} replace />;
}

/** Endereço antigo de um exercício: o id continua o mesmo. */
export function OldExerciseRedirect() {
  const { exerciseId } = useParams();
  return <Navigate to={exerciseId ? exercisePath(exerciseId) : '/aprendizado'} replace />;
}
