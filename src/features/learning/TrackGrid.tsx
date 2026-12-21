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
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Plus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { orderedTracks, trackProgress } from '../../domain/learning';
import type { Track } from '../../domain/types';
import { ProgressBar } from './ProgressBar';
import { TrackBadge } from './TrackBadge';
import { trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

/**
 * Cartões das trilhas, na ordem escolhida. Arrastar (ou Subir/Descer) muda a ordem, que é a
 * prioridade na Revisão de hoje: a posição 1 recebe a maior parte do limite de tópicos.
 */
export function TrackGrid({ onCreate }: { onCreate: () => void }) {
  const { tracks } = useData();
  const actions = useLearningActions();
  const sorted = orderedTracks(tracks);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = sorted.map((t) => t.id);
    void actions.reorderTracks(
      arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
    );
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={sorted.map((t) => t.id)} strategy={rectSortingStrategy}>
        <ol className="track-grid" aria-label="Trilhas, em ordem de prioridade na revisão">
          {sorted.map((track, index) => (
            <TrackCard key={track.id} track={track} position={index + 1} count={sorted.length} />
          ))}
          <li className="track-grid-add">
            <button type="button" className="track-card track-add" onClick={onCreate}>
              <Plus size={16} aria-hidden />
              Nova trilha
            </button>
          </li>
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function TrackCard({ track, position, count }: { track: Track; position: number; count: number }) {
  const { topics } = useData();
  const { today } = useToday();
  const actions = useLearningActions();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: track.id });
  const progress = trackProgress(
    topics.filter((t) => t.trackId === track.id),
    today,
  );

  return (
    <li
      ref={setNodeRef}
      className="track-card"
      data-dragging={isDragging || undefined}
      style={
        {
          '--track': trackColor(track.color),
          transform: CSS.Transform.toString(transform),
          transition,
        } as CSSProperties
      }
    >
      <span className="track-card-head">
        <TrackBadge track={track} size={36} />
        <span className="track-card-title">
          {/* O link cobre o cartão inteiro (ver .track-card-link::after). */}
          <Link to={`/aprendizado/trilha/${track.id}`} className="track-card-link track-name">
            {track.name}
          </Link>
          {track.description && <span className="track-desc">{track.description}</span>}
        </span>
        <span className="track-order">
          <span
            className="track-position"
            title="Posição na Revisão de hoje (1 = mais importante)"
            aria-label={`Posição ${position} de ${count} na Revisão de hoje`}
          >
            {position}º
          </span>
          <button
            type="button"
            className="icon-btn icon-btn-sm track-move"
            aria-label={`Subir ${track.name}`}
            title="Subir"
            disabled={position === 1}
            onClick={() => void actions.moveTrack(track, -1)}
          >
            <ArrowUp size={13} aria-hidden />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm track-move"
            aria-label={`Descer ${track.name}`}
            title="Descer"
            disabled={position === count}
            onClick={() => void actions.moveTrack(track, 1)}
          >
            <ArrowDown size={13} aria-hidden />
          </button>
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="drag-handle"
            aria-label={`Arrastar ${track.name} para mudar a ordem`}
            title="Arrastar para mudar a ordem"
            {...attributes}
            {...listeners}
          >
            <GripVertical size={14} aria-hidden />
          </button>
        </span>
      </span>
      <ProgressBar progress={progress} />
      <span className="track-meta">
        {progress.total === 0
          ? 'Nenhum tópico ainda'
          : `${progress.byStatus.mastered} de ${progress.total} dominados · ${progress.percent}%`}
        {progress.due > 0 && <span className="chip chip-warning">{progress.due} para revisar</span>}
      </span>
    </li>
  );
}
