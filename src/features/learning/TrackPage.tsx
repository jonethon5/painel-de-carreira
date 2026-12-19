import { ArrowDown, ArrowUp, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { Menu } from '../../components/Menu';
import { StatusIcon } from '../../components/StatusIcon';
import { Topbar } from '../../components/Topbar';
import { formatRelativeDay } from '../../domain/dates';
import { TOPIC_STATUS_LABELS, TOPIC_STATUSES } from '../../domain/enums';
import { cycleSteps, trackProgress } from '../../domain/learning';
import { ProgressBar } from './ProgressBar';
import { TrackDialog } from './TrackDialog';
import { TOPIC_STATUS_ICON, trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

export function TrackPage() {
  const { trackId } = useParams();
  const { tracks, topics, ready } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const actions = useLearningActions();
  const [editing, setEditing] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  const track = tracks.find((t) => t.id === trackId);
  const own = useMemo(
    () => topics.filter((t) => t.trackId === trackId).sort((a, b) => a.order - b.order),
    [topics, trackId],
  );

  if (!ready) return null;
  if (!track) return <Navigate to="/aprendizado" replace />;

  const progress = trackProgress(own, today);

  const addTopic = async (event: FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    await actions.createTopic(track, title);
    setNewTitle('');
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
          { label: track.name },
        ]}
        actions={
          <Menu
            label={`Ações da trilha ${track.name}`}
            items={[
              {
                label: 'Editar trilha',
                icon: <Pencil size={14} aria-hidden />,
                onSelect: () => setEditing(true),
              },
              {
                label: 'Excluir trilha',
                icon: <Trash2 size={14} aria-hidden />,
                destructive: true,
                separatorBefore: true,
                onSelect: async () => {
                  if (await actions.removeTrack(track)) navigate('/aprendizado');
                },
              },
            ]}
          />
        }
      />

      <div className="content content-narrow">
        <header
          className="track-head"
          style={{ '--track': trackColor(track.color) } as CSSProperties}
        >
          <h1>{track.name}</h1>
          {track.description && <p className="muted">{track.description}</p>}
          <ProgressBar progress={progress} />
          <div className="track-stats">
            {TOPIC_STATUSES.map((status) => (
              <span key={status}>
                <StatusIcon kind={TOPIC_STATUS_ICON[status]} />
                {progress.byStatus[status]} {TOPIC_STATUS_LABELS[status].toLowerCase()}
              </span>
            ))}
          </div>
        </header>

        <ol className="topic-list">
          {own.map((topic, index) => {
            const steps = cycleSteps(topic);
            const dueNow = topic.reviewDue !== undefined && topic.reviewDue <= today;
            return (
              <li key={topic.id} className="topic-row">
                <span className="topic-index">{index + 1}</span>
                <StatusIcon kind={TOPIC_STATUS_ICON[topic.status]} />
                <Link to={`/aprendizado/topico/${topic.id}`} className="topic-link">
                  <span className="topic-title">{topic.title}</span>
                  {topic.oneLiner && <span className="topic-sub">{topic.oneLiner}</span>}
                </Link>
                <span
                  className="cycle-dots hide-mobile"
                  aria-label={`Ciclo: ${steps.filter((s) => s.done).length} de ${steps.length} etapas`}
                >
                  {steps.map((s) => (
                    <span key={s.key} data-done={s.done || undefined} title={s.label} />
                  ))}
                </span>
                {topic.reviewDue && (
                  <span className={`chip ${dueNow ? 'chip-warning' : ''}`} title="Próxima revisão">
                    {dueNow ? 'Revisar hoje' : formatRelativeDay(topic.reviewDue, today)}
                  </span>
                )}
                <Menu
                  label={`Ações de ${topic.title}`}
                  items={[
                    {
                      label: 'Subir',
                      icon: <ArrowUp size={14} aria-hidden />,
                      disabled: index === 0,
                      onSelect: () => void actions.moveTopic(topic, -1),
                    },
                    {
                      label: 'Descer',
                      icon: <ArrowDown size={14} aria-hidden />,
                      disabled: index === own.length - 1,
                      onSelect: () => void actions.moveTopic(topic, 1),
                    },
                    {
                      label: 'Excluir',
                      icon: <Trash2 size={14} aria-hidden />,
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => void actions.removeTopic(topic),
                    },
                  ]}
                />
              </li>
            );
          })}
        </ol>

        <form className="topic-add" onSubmit={addTopic}>
          <Plus size={15} aria-hidden />
          <label className="sr-only" htmlFor="new-topic">
            Novo tópico
          </label>
          <input
            id="new-topic"
            className="input"
            placeholder={
              own.length ? 'Adicionar tópico…' : 'Primeiro tópico. Ex.: for-each, Streams, JOIN'
            }
            value={newTitle}
            maxLength={160}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!newTitle.trim()}>
            Adicionar
          </button>
        </form>
      </div>

      <TrackDialog
        open={editing}
        track={track}
        onClose={() => setEditing(false)}
        onSubmit={async (fields) => {
          await actions.updateTrack(track, fields);
          setEditing(false);
        }}
      />
    </>
  );
}
