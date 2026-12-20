import {
  ArrowLeft,
  ArrowRight,
  ClipboardCopy,
  Eye,
  GraduationCap,
  Lightbulb,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState, type ClipboardEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useConfirm, useData } from '../../app/contexts';
import { Topbar } from '../../components/Topbar';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import {
  changeExercise,
  exerciseStatus,
  exerciseTitle,
  parsePastedExercise,
  topicExercises,
} from '../../domain/exercises';
import { fileNameFor, languageFor } from '../../domain/highlight';
import {
  exercisePrompt,
  hintPrompt,
  nextExercisePrompt,
  solutionCheckPrompt,
} from '../../domain/learning';
import type { Topic, TopicExercise, Track } from '../../domain/types';
import { AutoField } from './AutoField';
import { CodeEditor } from './CodeEditor';
import { DifficultyBadge, DifficultyPicker, ExerciseStatusPill } from './ExerciseBits';
import { MarkdownView } from './MarkdownView';
import { exercisePath, exercisesPath } from './presentation';
import { StudyTimer } from './StudyTimer';
import { useDraft } from './useDraft';
import { useLearningActions } from './useLearningActions';

export function ExercisePage() {
  const { topicId, exerciseId } = useParams();
  const { topics, tracks, ready } = useData();
  if (!ready) return null;
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return <Navigate to="/aprendizado" replace />;
  const list = topicExercises(topic);
  const index = list.findIndex((e) => e.id === exerciseId);
  const exercise = list[index];
  if (!exercise) return <Navigate to={exercisesPath(topic.id)} replace />;
  const track = tracks.find((t) => t.id === topic.trackId);
  // A chave reinicia os rascunhos ao trocar de exercício.
  return (
    <ExerciseWorkspace
      key={exercise.id}
      exercise={exercise}
      topic={topic}
      track={track}
      list={list}
      index={index}
    />
  );
}

type Result = 'open' | 'help' | 'alone';

const RESULTS: { value: Result; label: string }[] = [
  { value: 'open', label: 'Ainda não resolvi' },
  { value: 'help', label: 'Resolvi com ajuda' },
  { value: 'alone', label: 'Resolvi sem ajuda' },
];

interface WorkspaceProps {
  topic: Topic;
  track: Track | undefined;
  exercise: TopicExercise;
  list: TopicExercise[];
  index: number;
}

function ExerciseWorkspace({ topic, track, exercise, list, index }: WorkspaceProps) {
  const actions = useLearningActions();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const previous = list[index - 1];
  const next = list[index + 1];
  const [editingStatement, setEditingStatement] = useState(!exercise.statement?.trim());
  // Título lido do texto colado, até o salvo chegar do banco.
  const [pastedTitle, setPastedTitle] = useState<string>();

  const save = (changes: Partial<TopicExercise>) =>
    void actions.changeExercises(topic.id, (current) =>
      changeExercise(current, exercise.id, changes, new Date()),
    );

  const result: Result = exercise.solvedAlone ? 'alone' : exercise.solvedWithHelp ? 'help' : 'open';

  const setResult = (value: Result) =>
    save({ solvedAlone: value === 'alone', solvedWithHelp: value === 'help' });

  const remove = async () => {
    const filled = exercise.statement?.trim() || exercise.attempt?.trim();
    if (filled) {
      const ok = await confirm({
        title: 'Excluir este exercício?',
        message: 'O enunciado, a sua solução e as anotações dele serão apagados.',
        confirmLabel: 'Excluir',
        destructive: true,
      });
      if (!ok) return;
    }
    await actions.changeExercises(topic.id, (current) =>
      current.filter((e) => e.id !== exercise.id),
    );
    navigate(exercisesPath(topic.id));
  };

  const createNext = async () => {
    const id = await actions.addExercise(topic.id);
    if (id) navigate(exercisePath(topic.id, id));
  };

  const title = exerciseTitle(exercise, index);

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
          { label: topic.title, to: `/aprendizado/topico/${topic.id}` },
          { label: 'Exercícios', to: exercisesPath(topic.id) },
          { label: `#${index + 1}` },
        ]}
        actions={<span className="muted hide-mobile">Salvo automaticamente</span>}
      />

      <div className="content exercise-page">
        <header className="exercise-head">
          <div className="exercise-head-main">
            <div className="exercise-head-top">
              <DifficultyBadge difficulty={exercise.difficulty} />
              <ExerciseStatusPill status={exerciseStatus(exercise)} />
              <span className="muted">
                #{index + 1} de {list.length}
                {exercise.createdAt &&
                  ` · criado em ${formatDayMonth(toLocalDate(new Date(exercise.createdAt)))}`}
              </span>
            </div>
            <TitleInput
              key={pastedTitle ?? ''}
              value={exercise.title ?? pastedTitle}
              placeholder={title}
              onSave={(value) => save({ title: value?.trim() || undefined })}
            />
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
                onTitleFilled={setPastedTitle}
              />
            ) : (
              <MarkdownView source={exercise.statement ?? ''} trackName={track?.name} />
            )}
            {!exercise.statement?.trim() && (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void actions.copyPrompt(
                    list.some((e) => e.statement?.trim())
                      ? nextExercisePrompt(track, topic)
                      : exercisePrompt(track, topic),
                  )
                }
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
              value={exercise.attempt}
              onSave={(attempt) => save({ attempt })}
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
                    onClick={() => setResult(r.value)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="exercise-result-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={!exercise.attempt?.trim()}
                  onClick={() =>
                    void actions.copyPrompt(solutionCheckPrompt(track, topic, exercise))
                  }
                >
                  <ClipboardCopy size={14} aria-hidden />
                  Copiar pedido para conferir
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!exercise.statement?.trim()}
                  onClick={() => void actions.copyPrompt(hintPrompt(track, topic, exercise))}
                >
                  <Lightbulb size={14} aria-hidden />
                  Pedir uma dica
                </button>
                <StudyTimer />
              </div>
            </div>

            <nav className="exercise-nav" aria-label="Outros exercícios">
              {previous ? (
                <Link className="btn btn-ghost" to={exercisePath(topic.id, previous.id)}>
                  <ArrowLeft size={14} aria-hidden />
                  Anterior
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link className="btn" to={exercisePath(topic.id, next.id)}>
                  Próximo exercício
                  <ArrowRight size={14} aria-hidden />
                </Link>
              ) : (
                <button type="button" className="btn" onClick={() => void createNext()}>
                  <Plus size={14} aria-hidden />
                  Novo exercício
                </button>
              )}
            </nav>
          </section>
        </div>
      </div>
    </>
  );
}

function TitleInput({
  value,
  placeholder,
  onSave,
}: {
  value: string | undefined;
  placeholder: string;
  onSave: (value: string | undefined) => void;
}) {
  const { draft, setDraft, flush } = useDraft(value, onSave);
  return (
    <h1 className="lesson-title exercise-title">
      <input
        value={draft}
        placeholder={placeholder}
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
 * Campo do enunciado. Ao colar num campo vazio a resposta do Claude, lê "Título:" e "Nível:"
 * do começo e preenche o título e o nível do exercício.
 */
function StatementEditor({
  exercise,
  onSave,
  onDone,
  onTitleFilled,
}: {
  exercise: TopicExercise;
  onSave: (changes: Partial<TopicExercise>) => void;
  onDone: () => void;
  /** O título veio do texto colado: o campo do título precisa mostrar o novo valor. */
  onTitleFilled: (title: string) => void;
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
    const changes: Partial<TopicExercise> = { statement: parsed.statement || undefined };
    if (parsed.title && !exercise.title?.trim()) changes.title = parsed.title;
    if (parsed.difficulty && !exercise.difficulty) changes.difficulty = parsed.difficulty;
    onSave(changes);
    if (changes.title) onTitleFilled(changes.title);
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
          'Cole aqui o exercício. Se começar com "Título:" e "Nível:", eles são preenchidos sozinhos.\n\nAceita markdown: `código`, **negrito**, listas e blocos ```.'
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
