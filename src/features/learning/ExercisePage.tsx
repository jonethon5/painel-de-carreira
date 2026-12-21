import {
  ArrowLeft,
  ArrowRight,
  ClipboardCopy,
  Eye,
  GraduationCap,
  Lightbulb,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useState, type ClipboardEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { Topbar } from '../../components/Topbar';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import type { SolvedBy } from '../../domain/enums';
import {
  exerciseCode,
  exerciseStatus,
  parsePastedExercise,
  trackExercises,
} from '../../domain/exercises';
import { fileNameFor, languageFor } from '../../domain/highlight';
import { hintPrompt, nextExercisePrompt, solutionCheckPrompt } from '../../domain/learning';
import type { EntityPatch, Exercise, Topic, Track } from '../../domain/types';
import { AutoField } from './AutoField';
import { CodeEditor } from './CodeEditor';
import { DifficultyBadge, DifficultyPicker, ExerciseStatusPill } from './ExerciseBits';
import { ExerciseTopics } from './ExerciseTopics';
import { RelatedTermsPanel } from './RelatedTermsPanel';
import { MarkdownView } from './MarkdownView';
import { exercisePath, trackExercisesPath } from './presentation';
import { StudyTimer } from './StudyTimer';
import { useDraft } from './useDraft';
import { useExerciseActions } from './useExerciseActions';
import { useLearningActions } from './useLearningActions';

export function ExercisePage() {
  const { exerciseId } = useParams();
  const { exercises, tracks, topics, ready } = useData();
  if (!ready) return null;
  const exercise = exercises.find((e) => e.id === exerciseId);
  if (!exercise) return <Navigate to="/aprendizado" replace />;
  const track = tracks.find((t) => t.id === exercise.trackId);
  const list = trackExercises(exercises, exercise.trackId);
  const byId = new Map(topics.map((t) => [t.id, t]));
  const linked = exercise.topicIds.flatMap((id) => byId.get(id) ?? []);
  // A chave reinicia os rascunhos ao trocar de exercício.
  return (
    <ExerciseWorkspace
      key={exercise.id}
      exercise={exercise}
      track={track}
      list={list}
      topics={linked}
    />
  );
}

type Result = 'open' | SolvedBy;

const RESULTS: { value: Result; label: string }[] = [
  { value: 'open', label: 'Ainda não resolvi' },
  { value: 'help', label: 'Resolvi com ajuda' },
  { value: 'alone', label: 'Resolvi sozinho' },
];

interface WorkspaceProps {
  exercise: Exercise;
  track: Track | undefined;
  list: Exercise[];
  /** Tópicos usados, na ordem marcada. */
  topics: Topic[];
}

function ExerciseWorkspace({ exercise, track, list, topics }: WorkspaceProps) {
  const actions = useExerciseActions();
  const { copyPrompt } = useLearningActions();
  const { exercises } = useData();
  const navigate = useNavigate();
  const index = list.findIndex((e) => e.id === exercise.id);
  const previous = list[index - 1];
  const next = list[index + 1];
  const [editingStatement, setEditingStatement] = useState(!exercise.statement?.trim());

  const save = (changes: EntityPatch<Exercise>) =>
    void actions.updateExercise(exercise.id, changes);

  const result: Result = exercise.solvedBy ?? 'open';
  // Nos pedidos, o assunto são os tópicos usados (ou o próprio título).
  const subject = { title: topics.map((t) => t.title).join(', ') || exercise.title };
  const firstTopic = topics[0];
  const work = { statement: exercise.statement, attempt: exercise.solution };
  const listPath = track ? trackExercisesPath(track.id) : '/aprendizado';

  const remove = async () => {
    if (await actions.removeExercise(exercise)) navigate(listPath);
  };

  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          ...(track ? [{ label: track.name, to: `/aprendizado/trilha/${track.id}` }] : []),
          { label: 'Exercícios', to: listPath },
          { label: `Exercício ${exerciseCode(exercise)}` },
        ]}
        actions={<span className="muted hide-mobile">Salvo automaticamente</span>}
      />

      <div className="content exercise-page">
        <header className="exercise-head">
          <div className="exercise-head-main">
            <div className="exercise-head-top">
              <span className="exercise-number" title={`Exercício ${exerciseCode(exercise)}`}>
                {exerciseCode(exercise)}
              </span>
              <DifficultyBadge difficulty={exercise.difficulty} />
              <ExerciseStatusPill status={exerciseStatus(exercise)} />
              <span className="muted">
                {index + 1} de {list.length} · criado em{' '}
                {formatDayMonth(toLocalDate(new Date(exercise.createdAt)))}
              </span>
            </div>
            <TitleInput value={exercise.title} onSave={(title) => title && save({ title })} />
          </div>
          <div className="exercise-head-actions">
            <DifficultyPicker
              value={exercise.difficulty}
              onChange={(difficulty) => save({ difficulty })}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label="Excluir exercício"
              title="Excluir exercício"
              onClick={() => void remove()}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </div>
        </header>

        <div className="exercise-grid">
          <section className="exercise-panel exercise-statement" aria-label="Enunciado">
            <div className="exercise-panel-head">
              <h2>Enunciado</h2>
              {exercise.statement?.trim() && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingStatement((v) => !v)}
                >
                  {editingStatement ? (
                    <Eye size={14} aria-hidden />
                  ) : (
                    <Pencil size={14} aria-hidden />
                  )}
                  {editingStatement ? 'Ver' : 'Editar'}
                </button>
              )}
            </div>
            {editingStatement ? (
              <StatementEditor
                exercise={exercise}
                onSave={save}
                onDone={() => setEditingStatement(false)}
              />
            ) : (
              <MarkdownView source={exercise.statement ?? ''} trackName={track?.name} />
            )}
            {!exercise.statement?.trim() && firstTopic && (
              <button
                type="button"
                className="btn"
                onClick={() => void copyPrompt(nextExercisePrompt(track, firstTopic, exercises))}
              >
                <ClipboardCopy size={14} aria-hidden />
                Copiar pedido de exercício
              </button>
            )}

            <div className="exercise-notes">
              <AutoField
                label="Anotações"
                value={exercise.notes}
                onSave={(notes) => save({ notes })}
                rows={4}
                placeholder="O que aprendeu, onde errou, o que revisar."
              />
            </div>
          </section>

          <section className="exercise-work" aria-label="Solução">
            <CodeEditor
              label="Minha solução"
              value={exercise.solution}
              onSave={(solution) => save({ solution })}
              fileName={fileNameFor(track?.name)}
              language={languageFor(track?.name)}
              placeholder="// Escreva a sua solução aqui"
            />

            <div className="exercise-panel exercise-result">
              <div className="toggle exercise-result-toggle" role="group" aria-label="Resultado">
                {RESULTS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    data-result={r.value}
                    aria-pressed={result === r.value}
                    onClick={() => save({ solvedBy: r.value === 'open' ? undefined : r.value })}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="exercise-result-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={!exercise.solution?.trim()}
                  onClick={() => void copyPrompt(solutionCheckPrompt(track, subject, work))}
                >
                  <ClipboardCopy size={14} aria-hidden />
                  Copiar pedido para conferir
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!exercise.statement?.trim()}
                  onClick={() => void copyPrompt(hintPrompt(track, subject, work))}
                >
                  <Lightbulb size={14} aria-hidden />
                  Pedir uma dica
                </button>
                <StudyTimer />
              </div>
            </div>

            <nav className="exercise-nav" aria-label="Outros exercícios">
              {previous ? (
                <Link className="btn btn-ghost" to={exercisePath(previous.id)}>
                  <ArrowLeft size={14} aria-hidden />
                  Exercício {exerciseCode(previous)}
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link className="btn" to={exercisePath(next.id)}>
                  Próximo: exercício {exerciseCode(next)}
                  <ArrowRight size={14} aria-hidden />
                </Link>
              ) : (
                <Link className="btn btn-ghost" to={listPath}>
                  Todos os exercícios
                </Link>
              )}
            </nav>
          </section>
        </div>

        <ExerciseTopics exercise={exercise} />
        <RelatedTermsPanel field="exerciseIds" id={exercise.id} trackId={exercise.trackId} />
      </div>
    </>
  );
}

function TitleInput({
  value,
  onSave,
}: {
  value: string;
  onSave: (value: string | undefined) => void;
}) {
  const { draft, setDraft, flush } = useDraft(value, onSave);
  return (
    <h1 className="lesson-title exercise-title">
      <input
        value={draft}
        placeholder="Título do exercício"
        maxLength={160}
        aria-label="Título do exercício"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={flush}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </h1>
  );
}

/**
 * Campo do enunciado. Ao colar num campo vazio a resposta do Claude, tira "Título:" e
 * "Dificuldade:" do começo (e preenche a dificuldade, se ainda não tiver).
 */
function StatementEditor({
  exercise,
  onSave,
  onDone,
}: {
  exercise: Exercise;
  onSave: (changes: EntityPatch<Exercise>) => void;
  onDone: () => void;
}) {
  const { draft, setDraft, flush } = useDraft(exercise.statement, (statement) =>
    onSave({ statement }),
  );

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (draft.trim()) return;
    const parsed = parsePastedExercise(event.clipboardData.getData('text'));
    if (!parsed.title && !parsed.difficulty) return;
    event.preventDefault();
    setDraft(parsed.statement);
    const changes: EntityPatch<Exercise> = { statement: parsed.statement || undefined };
    if (parsed.difficulty && !exercise.difficulty) changes.difficulty = parsed.difficulty;
    onSave(changes);
  };

  return (
    <div className="statement-editor">
      <textarea
        className="input"
        rows={12}
        maxLength={10000}
        value={draft}
        aria-label="Enunciado"
        placeholder={
          'Cole aqui o enunciado.\n\nAceita markdown: `código`, **negrito**, listas e blocos ```.'
        }
        onChange={(e) => setDraft(e.target.value)}
        onBlur={flush}
        onPaste={onPaste}
      />
      {draft.trim() && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            flush();
            onDone();
          }}
        >
          <Eye size={14} aria-hidden />
          Ver enunciado
        </button>
      )}
    </div>
  );
}
