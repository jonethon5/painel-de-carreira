import { ClipboardCopy, Code2, GraduationCap, Plus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import {
  codeLines,
  exerciseStats,
  exerciseStatus,
  exerciseTitle,
  topicExercises,
  type ExerciseStatus,
} from '../../domain/exercises';
import { exercisePrompt, nextExercisePrompt } from '../../domain/learning';
import type { Topic, TopicExercise, Track } from '../../domain/types';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { exercisePath, trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

type Filter = 'all' | 'todo' | 'trying' | 'solved';

const FILTERS: { value: Filter; label: string; match: (s: ExerciseStatus) => boolean }[] = [
  { value: 'all', label: 'Todos', match: () => true },
  { value: 'todo', label: 'Para fazer', match: (s) => s === 'new' },
  { value: 'trying', label: 'Em andamento', match: (s) => s === 'trying' },
  { value: 'solved', label: 'Resolvidos', match: (s) => s === 'alone' || s === 'help' },
];

export function ExercisesPage() {
  const { topicId } = useParams();
  const { topics, tracks, ready } = useData();
  if (!ready) return null;
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return <Navigate to="/aprendizado" replace />;
  const track = tracks.find((t) => t.id === topic.trackId);
  return <ExerciseList topic={topic} track={track} />;
}

/** Trecho do enunciado para a lista, sem a linha que virou título nem marcações. */
function preview(exercise: TopicExercise, title: string): string {
  const text = (exercise.statement ?? '')
    .split('\n')
    .filter((line) => !/^\s*(```|~~~)/.test(line))
    .map((line) => line.replace(/[`*_#>]/g, '').trim())
    .filter((line) => line && line !== title)
    .join(' ');
  return text.length > 180 ? `${text.slice(0, 177)}…` : text;
}

function ExerciseList({ topic, track }: { topic: Topic; track: Track | undefined }) {
  const actions = useLearningActions();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const list = topicExercises(topic);
  const stats = exerciseStats(list);
  const solved = stats.alone + stats.help;
  const active = FILTERS.find((f) => f.value === filter);
  const shown = list
    .map((exercise, index) => ({ exercise, index, status: exerciseStatus(exercise) }))
    .filter((item) => !active || active.match(item.status));

  const create = async () => {
    const id = await actions.addExercise(topic.id);
    if (id) navigate(exercisePath(topic.id, id));
  };

  const prompt = () =>
    void actions.copyPrompt(
      list.length > 0 ? nextExercisePrompt(track, topic) : exercisePrompt(track, topic),
    );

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
          { label: 'Exercícios' },
        ]}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => void create()}>
            <Plus size={15} aria-hidden />
            Novo exercício
          </button>
        }
      />

      <div className="content exercises">
        <header
          className="exercises-head"
          style={{ '--track': trackColor(track?.color ?? 'gray') } as CSSProperties}
        >
          <div>
            <span className="lesson-kicker">
              <span className="dot" style={{ '--dot': 'var(--track)' } as CSSProperties} />
              {track?.name} · {topic.title}
            </span>
            <h1>Exercícios</h1>
            {list.length > 0 && (
              <p className="exercises-summary">
                {stats.total} {stats.total === 1 ? 'exercício' : 'exercícios'} · {stats.alone} sem
                ajuda · {stats.help} com ajuda · {stats.trying} em andamento · {stats.todo} para
                fazer
              </p>
            )}
          </div>
          <div className="exercises-head-actions">
            <button type="button" className="btn" onClick={prompt}>
              <ClipboardCopy size={14} aria-hidden />
              {list.length > 0 ? 'Copiar pedido de outro exercício' : 'Copiar pedido de exercício'}
            </button>
          </div>
          {list.length > 0 && (
            <div
              className="exercises-progress"
              aria-label={`${solved} de ${stats.total} resolvidos`}
            >
              <span style={{ width: `${(stats.alone / stats.total) * 100}%` }} data-kind="alone" />
              <span style={{ width: `${(stats.help / stats.total) * 100}%` }} data-kind="help" />
            </div>
          )}
        </header>

        {list.length === 0 ? (
          <EmptyState
            icon={<Code2 size={32} strokeWidth={1.5} aria-hidden />}
            title="Nenhum exercício ainda"
            action={
              <button type="button" className="btn btn-primary" onClick={() => void create()}>
                <Plus size={15} aria-hidden />
                Novo exercício
              </button>
            }
          >
            Copie o pedido de exercício, cole a resposta do Claude num exercício novo e resolva no
            editor. O título e o nível são lidos sozinhos.
          </EmptyState>
        ) : (
          <>
            <div className="toggle exercises-filter" role="group" aria-label="Filtrar">
              {FILTERS.map((f) => {
                const count = list.filter((e) => f.match(exerciseStatus(e))).length;
                return (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={filter === f.value}
                    onClick={() => setFilter(f.value)}
                  >
                    {f.label} <span className="muted">{count}</span>
                  </button>
                );
              })}
            </div>

            <ol className="exercise-cards">
              {shown.map(({ exercise, index, status }) => {
                const title = exerciseTitle(exercise, index);
                const lines = codeLines(exercise.attempt);
                const text = preview(exercise, title);
                return (
                  <li key={exercise.id}>
                    <Link className="exercise-card" to={exercisePath(topic.id, exercise.id)}>
                      <div className="exercise-card-main">
                        <div className="exercise-card-title">
                          <DifficultyBadge difficulty={exercise.difficulty} />
                          <span className="exercise-num">#{index + 1}</span>
                          <span className="exercise-name">{title}</span>
                        </div>
                        <div className="exercise-card-meta">
                          <ExerciseStatusPill status={status} />
                          <span>
                            {lines === 0
                              ? 'sem código'
                              : `${lines} ${lines === 1 ? 'linha' : 'linhas'} de código`}
                          </span>
                          {exercise.updatedAt && (
                            <span>
                              atualizado em{' '}
                              {formatDayMonth(toLocalDate(new Date(exercise.updatedAt)))}
                            </span>
                          )}
                          {exercise.notes?.trim() && <span>com anotações</span>}
                        </div>
                        {text && <p className="exercise-card-preview">{text}</p>}
                      </div>
                      {track && <span className="exercise-card-lang">{track.name}</span>}
                    </Link>
                  </li>
                );
              })}
            </ol>
            {shown.length === 0 && <p className="muted exercises-none">Nada neste filtro.</p>}
          </>
        )}
      </div>
    </>
  );
}
