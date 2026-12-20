import { ClipboardCopy, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '../../app/contexts';
import { nextExercisePrompt, solutionCheckPrompt } from '../../domain/learning';
import type { EntityPatch, Topic, TopicExercise, Track } from '../../domain/types';
import { AutoField } from './AutoField';

const MAX_EXERCISES = 30;

interface ExtraExercisesProps {
  topic: Topic;
  track: Track | undefined;
  save: (changes: EntityPatch<Topic>) => void;
  copyPrompt: (text: string) => void;
}

/**
 * Exercícios além do primeiro: o mesmo tópico em cenários diferentes.
 * O primeiro continua nos campos do próprio tópico.
 */
export function ExtraExercises({ topic, track, save, copyPrompt }: ExtraExercisesProps) {
  const confirm = useConfirm();
  const exercises = topic.exercises ?? [];

  const update = (id: string, changes: Partial<TopicExercise>) =>
    save({ exercises: exercises.map((e) => (e.id === id ? { ...e, ...changes } : e)) });

  const add = () =>
    save({ exercises: [...exercises, { id: crypto.randomUUID(), solvedAlone: false }] });

  const remove = async (exercise: TopicExercise) => {
    const filled = exercise.statement?.trim() || exercise.attempt?.trim();
    if (filled) {
      const ok = await confirm({
        title: 'Remover este exercício?',
        message: 'O enunciado e a sua solução deste exercício serão apagados.',
        confirmLabel: 'Remover',
        destructive: true,
      });
      if (!ok) return;
    }
    save({ exercises: exercises.filter((e) => e.id !== exercise.id) });
  };

  return (
    <>
      {exercises.map((exercise, index) => (
        <div key={exercise.id} className="extra-exercise">
          <div className="extra-exercise-head">
            <h3 className="lesson-sub">Exercício {index + 2}</h3>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remover exercício ${index + 2}`}
              title="Remover exercício"
              onClick={() => void remove(exercise)}
            >
              <Trash2 size={14} aria-hidden />
            </button>
          </div>
          <AutoField
            label="Enunciado"
            value={exercise.statement}
            onSave={(statement) => update(exercise.id, { statement })}
            rows={3}
            placeholder="Cole aqui o enunciado."
          />
          <AutoField
            label="Minha solução"
            value={exercise.attempt}
            onSave={(attempt) => update(exercise.id, { attempt })}
            rows={8}
            maxLength={20000}
            code
          />
          <div className="lesson-row">
            <label className="check">
              <input
                type="checkbox"
                checked={exercise.solvedAlone}
                onChange={(e) => update(exercise.id, { solvedAlone: e.target.checked })}
              />
              Resolvi sem ajuda
            </label>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!exercise.attempt?.trim()}
              onClick={() => copyPrompt(solutionCheckPrompt(track, topic, exercise))}
            >
              <ClipboardCopy size={14} aria-hidden />
              Copiar pedido para conferir a solução
            </button>
          </div>
        </div>
      ))}

      <div className="lesson-actions extra-exercise-add">
        <button
          type="button"
          className="btn"
          disabled={exercises.length >= MAX_EXERCISES}
          onClick={add}
        >
          <Plus size={14} aria-hidden />
          Adicionar exercício
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => copyPrompt(nextExercisePrompt(track, topic))}
        >
          <ClipboardCopy size={14} aria-hidden />
          Copiar pedido de outro exercício
        </button>
        <span className="side-hint">
          Outro cenário do mesmo assunto. O pedido lista os que você já fez para não repetir.
        </span>
      </div>
    </>
  );
}
