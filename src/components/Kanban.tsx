import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { StatusIcon, type StatusKind } from './StatusIcon';

export interface KanbanColumn<S extends string> {
  id: S;
  label: string;
  icon: StatusKind;
  emptyLabel?: string;
}

interface KanbanProps<S extends string, T extends { id: string }> {
  label: string;
  columns: KanbanColumn<S>[];
  items: T[];
  getColumn: (item: T) => S;
  renderCard: (item: T) => ReactNode;
  onMove: (item: T, to: S) => void;
  onAdd?: (column: S) => void;
  addLabel?: string;
  /** Cartões por coluna antes do "Ver mais". */
  pageSize?: number;
}

// Primeiro onde o ponteiro está; se estiver fora de tudo, a maior interseção.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/**
 * Quadro Kanban. Com mouse, os cards podem ser arrastados entre colunas.
 * No toque, as colunas rolam para o lado e o card é movido pelo ícone de status
 * ou pelo menu (que também atende o teclado).
 */
export function Kanban<S extends string, T extends { id: string }>({
  label,
  columns,
  items,
  getColumn,
  renderCard,
  onMove,
  onAdd,
  addLabel = 'Adicionar',
  pageSize = 20,
}: KanbanProps<S, T>) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  /** Quantos cartões cada coluna mostra (cresce com o "Ver mais"). */
  const [shown, setShown] = useState<Partial<Record<S, number>>>({});
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // No toque: segurar o card por um instante para arrastar; deslizar rápido continua rolando.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const boardRef = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; scroll: number; id: number } | null>(null);
  const [panning, setPanning] = useState(false);

  // Arrastar o fundo do quadro com o mouse rola as colunas para o lado (como no Trello).
  const onPanStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('.draggable, button, a, input, select, textarea')) return;
    const board = boardRef.current;
    if (!board || board.scrollWidth <= board.clientWidth) return;
    pan.current = { x: event.clientX, scroll: board.scrollLeft, id: event.pointerId };
    board.setPointerCapture(event.pointerId);
    setPanning(true);
  };
  const onPanMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = pan.current;
    if (!state || !boardRef.current) return;
    boardRef.current.scrollLeft = state.scroll - (event.clientX - state.x);
  };
  const onPanEnd = () => {
    if (pan.current) boardRef.current?.releasePointerCapture(pan.current.id);
    pan.current = null;
    setPanning(false);
  };

  const byColumn = new Map<S, T[]>(columns.map((c) => [c.id, []]));
  for (const item of items) byColumn.get(getColumn(item))?.push(item);
  const dragging = draggingId ? items.find((i) => i.id === draggingId) : undefined;

  const handleDragStart = (event: DragStartEvent) => setDraggingId(String(event.active.id));
  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingId(null);
    const item = items.find((i) => i.id === event.active.id);
    const to = event.over?.id as S | undefined;
    if (item && to && getColumn(item) !== to) onMove(item, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingId(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable: 'Use o menu de ações do cartão para movê-lo entre colunas pelo teclado.',
        },
      }}
    >
      <div
        ref={boardRef}
        className="board board-pan"
        role="region"
        aria-label={label}
        data-panning={panning}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
      >
        {columns.map((column) => {
          const list = byColumn.get(column.id) ?? [];
          const limit = shown[column.id] ?? pageSize;
          const hidden = list.length - limit;
          return (
            <DroppableColumn
              key={column.id}
              column={column}
              count={list.length}
              onAdd={onAdd && (() => onAdd(column.id))}
              addLabel={addLabel}
            >
              {list.slice(0, limit).map((item) => (
                <DraggableCard key={item.id} id={item.id}>
                  {renderCard(item)}
                </DraggableCard>
              ))}
              {hidden > 0 && (
                <button
                  type="button"
                  className="column-more"
                  onClick={() => setShown((s) => ({ ...s, [column.id]: limit + pageSize }))}
                >
                  Ver mais {Math.min(hidden, pageSize)} de {hidden}
                </button>
              )}
              {hidden <= 0 && limit > pageSize && (
                <button
                  type="button"
                  className="column-more"
                  onClick={() => setShown((s) => ({ ...s, [column.id]: pageSize }))}
                >
                  Mostrar menos
                </button>
              )}
            </DroppableColumn>
          );
        })}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
        {dragging ? <div className="card-overlay-wrap">{renderCard(dragging)}</div> : null}
      </DragOverlay>
    </DndContext>
  );
}

function DroppableColumn<S extends string>({
  column,
  count,
  onAdd,
  addLabel,
  children,
}: {
  column: KanbanColumn<S>;
  count: number;
  onAdd?: () => void;
  addLabel: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section ref={setNodeRef} className="column" data-over={isOver} aria-label={column.label}>
      <header className="column-header">
        <StatusIcon kind={column.icon} />
        <h2>{column.label}</h2>
        <span className="count">{count}</span>
        {onAdd && (
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label={`${addLabel} em ${column.label}`}
            onClick={onAdd}
          >
            <Plus size={15} aria-hidden />
          </button>
        )}
      </header>
      <div className="column-body">
        {count === 0 ? (
          <p className="column-empty">{column.emptyLabel ?? 'Nenhum item'}</p>
        ) : (
          children
        )}
        {onAdd && (
          <button type="button" className="column-add" onClick={onAdd}>
            <Plus size={14} aria-hidden />
            {addLabel}
          </button>
        )}
      </div>
    </section>
  );
}

function DraggableCard({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id });
  // Só os eventos do mouse: o teclado e o toque usam o menu do cartão.
  return (
    <div ref={setNodeRef} {...listeners} data-dragging={isDragging} className="draggable">
      {children}
    </div>
  );
}
