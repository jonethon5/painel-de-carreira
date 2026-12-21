import { CalendarClock, Plus, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { normalizeSearch as fold } from '../../domain/applications';
import { MAX_EXERCISE_TOPICS } from '../../domain/schemas';
import type { Exercise } from '../../domain/types';
import { topicPath } from './presentation';
import { useExerciseActions } from './useExerciseActions';
import { useLearningActions } from './useLearningActions';

/** Prazos oferecidos para a primeira revisão dos tópicos do exercício. */
const REVIEW_IN_DAYS = [1, 3, 7] as const;

/**
 * "Tópicos usados" do exercício: links para os tópicos, marcar os que já existem na trilha
 * ou criar um novo só com o nome.
 */
export function ExerciseTopics({ exercise }: { exercise: Exercise }) {
  const { topics } = useData();
  const actions = useExerciseActions();
  const { scheduleTopicsReview } = useLearningActions();
  const id = useId();
  const [name, setName] = useState('');
  const own = topics
    .filter((t) => t.trackId === exercise.trackId)
    .sort((a, b) => a.order - b.order);
  const byId = new Map(topics.map((t) => [t.id, t]));
  const linked = exercise.topicIds.flatMap((topicId) => byId.get(topicId) ?? []);
  const query = fold(name);
  const available = own.filter(
    (t) => !exercise.topicIds.includes(t.id) && (!query || fold(t.title).includes(query)),
  );
  const exact = own.find((t) => fold(t.title) === query);
  const full = exercise.topicIds.length >= MAX_EXERCISE_TOPICS;
  const alreadyLinked = exact !== undefined && exercise.topicIds.includes(exact.id);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const title = name.trim();
    if (!title || full || alreadyLinked) return;
    if (exact) await actions.linkTopic(exercise.id, exact.id);
    else await actions.createTopicFor(exercise, title);
    setName('');
  };

  return (
    <section className="exercise-panel exercise-topics" aria-labelledby={`${id}-title`}>
      <div className="exercise-panel-head">
        <h2 id={`${id}-title`}>Tópicos usados</h2>
        {linked.length > 0 && (
          <div className="exercise-review-schedule" role="group" aria-label="Revisar os tópicos em">
            <CalendarClock size={14} aria-hidden />
            <span>Revisar os tópicos em:</span>
            <div className="toggle">
              {REVIEW_IN_DAYS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => void scheduleTopicsReview(exercise.topicIds, days)}
                >
                  {days === 1 ? '1 dia' : `${days} dias`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {linked.length === 0 ? (
        <p className="muted exercise-topics-empty">Nenhum tópico marcado ainda.</p>
      ) : (
        <ul className="exercise-topic-chips">
          {linked.map((topic) => (
            <li key={topic.id} className="exercise-topic-chip">
              <Link to={topicPath(topic.id)}>{topic.title}</Link>
              <button
                type="button"
                aria-label={`Tirar ${topic.title} dos tópicos usados`}
                title="Tirar"
                onClick={() => void actions.unlinkTopic(exercise.id, topic.id)}
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="exercise-topic-add" onSubmit={(e) => void submit(e)}>
        <label className="sr-only" htmlFor={`${id}-name`}>
          Marcar ou criar tópico
        </label>
        <input
          id={`${id}-name`}
          className="input"
          placeholder="Procurar tópico ou criar um novo"
          value={name}
          maxLength={160}
          disabled={full}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!name.trim() || full || alreadyLinked}>
          <Plus size={14} aria-hidden />
          {alreadyLinked ? 'Já marcado' : exact ? 'Marcar' : 'Criar tópico'}
        </button>
      </form>

      {available.length > 0 && (
        <div className="exercise-topic-options" role="group" aria-label="Tópicos da trilha">
          {available.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="chip-btn"
              disabled={full}
              onClick={() => {
                void actions.linkTopic(exercise.id, topic.id);
                setName('');
              }}
            >
              <Plus size={12} aria-hidden />
              {topic.title}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
