import { Plus } from 'lucide-react';
import { useId, useState, type ClipboardEvent, type FormEvent } from 'react';
import { parsePastedExercise } from '../../domain/exercises';
import type { ExerciseDifficulty } from '../../domain/enums';
import { DifficultyPicker } from './ExerciseBits';
import type { QuickExerciseFields } from './useExerciseActions';

/**
 * Cadastro rápido: só título e dificuldade. Colar no título a resposta do Claude
 * ("Título:", "Dificuldade:" e o enunciado) preenche tudo de uma vez.
 */
export function QuickExerciseForm({
  nextCode,
  onCreate,
}: {
  /** Número que o exercício vai ganhar, ex.: "21". */
  nextCode: string;
  onCreate: (fields: QuickExerciseFields) => Promise<void>;
}) {
  const id = useId();
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>();
  const [statement, setStatement] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ready = Boolean(title.trim() && difficulty);

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    const parsed = parsePastedExercise(text);
    if (!parsed.title) return;
    event.preventDefault();
    setTitle(parsed.title);
    if (parsed.difficulty) setDifficulty(parsed.difficulty);
    setStatement(parsed.statement || undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!difficulty || !title.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate({ title: title.trim(), difficulty, statement });
      setTitle('');
      setDifficulty(undefined);
      setStatement(undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="quick-exercise" onSubmit={(e) => void submit(e)}>
      <span className="exercise-number" aria-hidden>
        {nextCode}
      </span>
      <label className="sr-only" htmlFor={`${id}-title`}>
        Título do novo exercício
      </label>
      <input
        id={`${id}-title`}
        className="input"
        placeholder="Novo exercício: título (ou cole a resposta do Claude)"
        value={title}
        maxLength={160}
        onChange={(e) => setTitle(e.target.value)}
        onPaste={onPaste}
      />
      <DifficultyPicker value={difficulty} onChange={setDifficulty} required />
      <button type="submit" className="btn btn-primary" disabled={!ready || busy}>
        <Plus size={14} aria-hidden />
        Criar
      </button>
      {statement && <p className="quick-exercise-hint">O enunciado colado será salvo junto.</p>}
      {title.trim() && !difficulty && (
        <p className="quick-exercise-hint">Escolha a dificuldade para criar.</p>
      )}
    </form>
  );
}
