import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  GraduationCap,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { DatePick } from '../../components/DatePick';
import { Menu } from '../../components/Menu';
import { StatusIcon } from '../../components/StatusIcon';
import { Topbar } from '../../components/Topbar';
import { formatRelativeDay } from '../../domain/dates';
import { TOPIC_STATUS_LABELS, TOPIC_STATUSES } from '../../domain/enums';
import { canMaster, cycleSteps, trackProgress } from '../../domain/learning';
import type { Topic, Track } from '../../domain/types';
import { MaterialsList } from './MaterialsList';
import { ProgressBar } from './ProgressBar';
import { StudySources } from './StudySources';
import { TrackBadge } from './TrackBadge';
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
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = own.map((t) => t.id);
    const moved = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    void actions.reorderTopics(moved);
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

      <div className="content content-wide">
        <header
          className="track-head"
          style={{ '--track': trackColor(track.color) } as CSSProperties}
        >
          <div className="track-title">
            <TrackBadge track={track} size={44} />
            <div>
              <h1>{track.name}</h1>
              {track.description && <p className="muted">{track.description}</p>}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
              <Pencil size={14} aria-hidden />
              Editar
            </button>
          </div>
          <ProgressBar progress={progress} />
          <div className="track-stats">
            {TOPIC_STATUSES.map((status) => (
              <span key={status}>
                <StatusIcon kind={TOPIC_STATUS_ICON[status]} />
                {progress.byStatus[status]} {TOPIC_STATUS_LABELS[status].toLowerCase()}
              </span>
            ))}
            <span className="muted">{progress.percent}% dominado</span>
          </div>
        </header>

        <ol className="how-steps" aria-label="Como funciona">
          <li>
            <strong>1</strong> Adicione o tópico
          </li>
          <li>
            <strong>2</strong>
            <span>
              Marque <em>Estudar em</em>: vira tarefa em Tarefas
            </span>
          </li>
          <li>
            <strong>3</strong> Abra o tópico e faça o ciclo
          </li>
          <li>
            <strong>4</strong>
            <span>
              Revise quando aparecer em <Link to="/aprendizado/revisao">Revisão</Link>
            </span>
          </li>
        </ol>

        {own.length > 0 && (
          <div className="topic-head" aria-hidden>
            <span />
            <span>Tópico</span>
            <span>Status</span>
            <span className="hide-mobile">Estudar em</span>
            <span className="hide-mobile">Revisão</span>
            <span />
          </div>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={own.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <ol className="topic-list">
              {own.map((topic, index) => (
                <TopicRow
                  key={topic.id}
                  topic={topic}
                  track={track}
                  index={index}
                  count={own.length}
                  today={today}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>

        <form className="topic-add" onSubmit={addTopic}>
          <Plus size={15} aria-hidden />
          <label className="sr-only" htmlFor="new-topic">
            Novo tópico
          </label>
          <input
            id="new-topic"
            className="input"
            placeholder={
              own.length ? 'Adicionar tópico…' : 'Primeiro tópico. Ex.: if/else, for-each, Streams'
            }
            value={newTitle}
            maxLength={160}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!newTitle.trim()}>
            Adicionar
          </button>
        </form>

        <div className="track-extra">
          <section className="side-card">
            <h3>Onde estudar</h3>
            <p className="side-hint">
              Buscas sobre {track.name} em geral. Em cada tópico há buscas só sobre ele.
            </p>
            <StudySources track={track} />
          </section>
          <section className="side-card">
            <h3>Materiais da trilha</h3>
            <MaterialsList trackId={track.id} wholeTrack />
          </section>
        </div>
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

interface TopicRowProps {
  topic: Topic;
  track: Track;
  index: number;
  count: number;
  today: string;
}

function TopicRow({ topic, track, index, count, today }: TopicRowProps) {
  const navigate = useNavigate();
  const actions = useLearningActions();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: topic.id });
  const steps = cycleSteps(topic);
  const study = actions.studyTask(topic);
  const dueNow = topic.reviewDue !== undefined && topic.reviewDue <= today;
  const overdue = topic.reviewDue !== undefined && topic.reviewDue < today;
  const open = () => navigate(`/aprendizado/topico/${topic.id}`);

  return (
    <li
      ref={setNodeRef}
      className="topic-row"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onClick={(event) => {
        // A linha toda abre o tópico, menos os controles dentro dela.
        if (!(event.target as HTMLElement).closest('button, a, input, .menu')) open();
      }}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="drag-handle"
        aria-label={`Arrastar ${topic.title} para mudar a ordem`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} aria-hidden />
      </button>
      <div className="topic-main">
        <span className="topic-index">{index + 1}</span>
        <Link to={`/aprendizado/topico/${topic.id}`} className="topic-link">
          <span className="topic-title">{topic.title}</span>
          {topic.oneLiner && <span className="topic-sub">{topic.oneLiner}</span>}
        </Link>
        <span
          className="cycle-dots hide-mobile"
          title={steps.map((s) => `${s.label}: ${s.done ? 'feito' : 'pendente'}`).join(' · ')}
        >
          {steps.map((s) => (
            <span key={s.key} data-done={s.done || undefined} />
          ))}
        </span>
      </div>
      <Menu
        label={`Status de ${topic.title}`}
        align="start"
        triggerClassName="status-chip"
        triggerProps={{ 'aria-label': `Status: ${TOPIC_STATUS_LABELS[topic.status]}. Mudar` }}
        trigger={
          <>
            <StatusIcon kind={TOPIC_STATUS_ICON[topic.status]} />
            {TOPIC_STATUS_LABELS[topic.status]}
          </>
        }
        items={TOPIC_STATUSES.map((status) => ({
          label:
            status === 'mastered' && !canMaster(topic)
              ? `${TOPIC_STATUS_LABELS[status]} (falta a regra)`
              : TOPIC_STATUS_LABELS[status],
          icon: <StatusIcon kind={TOPIC_STATUS_ICON[status]} />,
          checked: status === topic.status,
          disabled: status === 'mastered' && !canMaster(topic) && topic.status !== 'mastered',
          onSelect: () => status !== topic.status && void actions.setTopicStatus(topic, status),
        }))}
      />
      <span className="hide-mobile">
        <DatePick
          label={`Estudar ${topic.title} em`}
          value={study?.dueDate}
          today={today}
          emptyLabel="Marcar data"
          clearLabel="Tirar a data"
          highlightDue
          onChange={(date) => void actions.planStudy(topic, track, date)}
        />
      </span>
      <span className="hide-mobile topic-review">
        {topic.reviewDue ? (
          <span className={`chip ${overdue ? 'chip-danger' : dueNow ? 'chip-warning' : ''}`}>
            {overdue ? 'Atrasada' : dueNow ? 'Hoje' : formatRelativeDay(topic.reviewDue, today)}
          </span>
        ) : (
          <span className="muted">—</span>
        )}
      </span>
      <span className="topic-actions">
        <Menu
          label={`Ações de ${topic.title}`}
          items={[
            { label: 'Abrir', icon: <ChevronRight size={14} aria-hidden />, onSelect: open },
            {
              label: 'Subir',
              icon: <ArrowUp size={14} aria-hidden />,
              disabled: index === 0,
              separatorBefore: true,
              onSelect: () => void actions.moveTopic(topic, -1),
            },
            {
              label: 'Descer',
              icon: <ArrowDown size={14} aria-hidden />,
              disabled: index === count - 1,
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
      </span>
    </li>
  );
}
