import {
  DndContext,
  DragOverlay,
  PointerSensor,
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
import { useState, type CSSProperties, type ReactNode } from 'react';
import { SegmentedControl } from './SegmentedControl';
import { useIsDesktop } from './useMediaQuery';

export interface KanbanColumn<S extends string> {
  id: S;
  label: string;
  /** Rótulo curto para o seletor do celular. */
  shortLabel?: string;
  emptyLabel?: string;
}

interface KanbanProps<S extends string, T extends { id: string }> {
  label: string;
  columns: KanbanColumn<S>[];
  items: T[];
  getColumn: (item: T) => S;
  renderCard: (item: T) => ReactNode;
  onMove: (item: T, to: S) => void;
  /** Coluna aberta no celular (controlada pela tela, para lembrar a escolha). */
  activeColumn: S;
  onActiveColumnChange: (column: S) => void;
}

// Primeiro onde o ponteiro está; se estiver fora de tudo, a maior interseção.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/**
 * Quadro Kanban. No PC mostra todas as colunas e aceita arrastar e soltar;
 * no celular mostra uma coluna por vez com um seletor no topo.
 * Em ambos, cada card também pode ser movido pelo menu (acessível por teclado).
 */
export function Kanban<S extends string, T extends { id: string }>(props: KanbanProps<S, T>) {
  const {
    label,
    columns,
    items,
    getColumn,
    renderCard,
    onMove,
    activeColumn,
    onActiveColumnChange,
  } = props;
  const isDesktop = useIsDesktop();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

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

  if (!isDesktop) {
    const current = columns.find((c) => c.id === activeColumn) ?? columns[0];
    if (!current) return null;
    const list = byColumn.get(current.id) ?? [];
    return (
      <div className="board" aria-label={label}>
        <SegmentedControl
          className="board-tabs"
          label="Coluna"
          value={current.id}
          onChange={onActiveColumnChange}
          options={columns.map((c) => ({
            value: c.id,
            label: c.shortLabel ?? c.label,
            count: byColumn.get(c.id)?.length ?? 0,
          }))}
        />
        <section className="column" aria-label={current.label}>
          <div className="column-body">
            {list.length === 0 ? (
              <p className="column-empty">{current.emptyLabel ?? 'Nada aqui.'}</p>
            ) : (
              list.map((item) => <div key={item.id}>{renderCard(item)}</div>)
            )}
          </div>
        </section>
      </div>
    );
  }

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
        className="board"
        aria-label={label}
        style={{ '--cols': columns.length } as CSSProperties}
      >
        {columns.map((column) => (
          <DroppableColumn
            key={column.id}
            column={column}
            count={byColumn.get(column.id)?.length ?? 0}
          >
            {(byColumn.get(column.id) ?? []).map((item) => (
              <DraggableCard key={item.id} id={item.id}>
                {renderCard(item)}
              </DraggableCard>
            ))}
          </DroppableColumn>
        ))}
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
  children,
}: {
  column: KanbanColumn<S>;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section ref={setNodeRef} className="column" data-over={isOver} aria-label={column.label}>
      <header className="column-header">
        <h2 style={{ font: 'inherit' }}>{column.label}</h2>
        <span className="count">{count}</span>
      </header>
      <div className="column-body">
        {count === 0 ? (
          <p className="column-empty">{column.emptyLabel ?? 'Arraste cards para cá.'}</p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

function DraggableCard({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id });
  // Só os eventos de ponteiro: o teclado usa o menu do cartão (evita botão dentro de botão).
  return (
    <div ref={setNodeRef} {...listeners} data-dragging={isDragging} className="draggable">
      {children}
    </div>
  );
}
