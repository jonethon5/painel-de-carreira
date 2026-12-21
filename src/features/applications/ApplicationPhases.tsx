import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useId, useState } from 'react';
import { FieldShell, TextAreaField, TextField } from '../../components/fields';
import { formatDayMonth, formatDeadline } from '../../domain/dates';
import { PHASE_STATUS_LABELS, PHASE_STATUSES, type PhaseStatus } from '../../domain/enums';
import {
  becameRejected,
  currentPhase,
  movePhase,
  PHASE_SUGGESTIONS,
  reorderPhase,
  waitingOnOffer,
} from '../../domain/phases';
import { PhaseProgress } from './PhaseProgress';
import {
  phaseView,
  toContactDraft,
  toPhaseDraft,
  type ContactDraft,
  type PhaseDraft,
} from './processDrafts';

const OTHER = '__outra';

interface ApplicationPhasesProps {
  phases: PhaseDraft[];
  contacts: ContactDraft[];
  errors: Record<string, string>;
  today: string;
  /** A candidatura já está em Teste/Entrevista. */
  inInterview: boolean;
  onChange: (phases: PhaseDraft[]) => void;
  onContactsChange: (contacts: ContactDraft[]) => void;
  /** Uma fase acabou de ser marcada como Reprovada. */
  onRejected: (phase: PhaseDraft) => void;
  /** Mover a candidatura para Teste/Entrevista (só quando você pede). */
  onKeepInterview: () => void;
}

/** Linha do tempo das fases do processo seletivo, editável e em ordem. */
export function ApplicationPhases({
  phases,
  contacts,
  errors,
  today,
  inInterview,
  onChange,
  onContactsChange,
  onRejected,
  onKeepInterview,
}: ApplicationPhasesProps) {
  const listId = useId();
  // Só a fase atual começa aberta; clicar abre ou fecha qualquer uma.
  const [open, setOpen] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const views = phases.map(phaseView);
  const current = currentPhase(views);
  const currentId = current?.phase?.id;

  const isOpen = (id: string) => open.get(id) ?? id === currentId;
  const toggle = (id: string, value?: boolean) =>
    setOpen((map) => new Map(map).set(id, value ?? !isOpen(id)));

  const update = (id: string, patch: Partial<PhaseDraft>) =>
    onChange(phases.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const setStatus = (phase: PhaseDraft, status: PhaseStatus) => {
    update(phase.id, { status });
    if (becameRejected(phase.status, status)) onRejected({ ...phase, status });
  };

  const add = () => {
    const phase = toPhaseDraft();
    onChange([...phases, phase]);
    toggle(phase.id, true);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = phases.map((p) => p.id);
    onChange(reorderPhase(phases, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  const saveAsContact = (phase: PhaseDraft) => {
    const contact = toContactDraft({
      name: phase.interviewerName.trim(),
      email: phase.interviewerEmail.trim() || undefined,
      role: 'interviewer',
    });
    onContactsChange([...contacts, contact]);
    update(phase.id, {
      contactId: contact.id,
      typedInterviewer: false,
      interviewerName: '',
      interviewerEmail: '',
    });
  };

  return (
    <section className="process-section" aria-label="Fases do processo seletivo">
      <div className="process-head">
        {phases.length > 0 ? (
          <PhaseProgress phases={views} />
        ) : (
          <span className="muted">Nenhuma fase ainda.</span>
        )}
        <button type="button" className="btn" onClick={add} disabled={phases.length >= 30}>
          <Plus size={14} aria-hidden />
          Adicionar fase
        </button>
      </div>

      <datalist id={`${listId}-names`}>
        {PHASE_SUGGESTIONS.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {phases.length === 0 ? (
        <p className="muted process-empty">
          Anote cada etapa do processo: triagem, testes, entrevistas, proposta. As datas entram no
          Calendário e em Seus prazos.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={phases.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ol className="phase-timeline">
              {phases.map((phase, index) => (
                <PhaseItem
                  key={phase.id}
                  phase={phase}
                  index={index}
                  count={phases.length}
                  current={phase.id === currentId}
                  open={isOpen(phase.id)}
                  contacts={contacts}
                  errors={errors}
                  today={today}
                  namesListId={`${listId}-names`}
                  onToggle={() => toggle(phase.id)}
                  onUpdate={(patch) => update(phase.id, patch)}
                  onStatus={(status) => setStatus(phase, status)}
                  onMove={(delta) => onChange(movePhase(phases, index, delta))}
                  onRemove={() => onChange(phases.filter((p) => p.id !== phase.id))}
                  onSaveContact={() => saveAsContact(phase)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {waitingOnOffer(views) && (
        <div className="process-note" role="status">
          <p>
            Todas as fases foram concluídas e a última é a Proposta. A candidatura fica em
            Teste/Entrevista até você decidir; quando decidir, mude o status para Encerrada.
          </p>
          {!inInterview && (
            <button type="button" className="btn btn-sm" onClick={onKeepInterview}>
              Mover para Teste/Entrevista
            </button>
          )}
        </div>
      )}
    </section>
  );
}

interface PhaseItemProps {
  phase: PhaseDraft;
  index: number;
  count: number;
  current: boolean;
  open: boolean;
  contacts: ContactDraft[];
  errors: Record<string, string>;
  today: string;
  namesListId: string;
  onToggle: () => void;
  onUpdate: (patch: Partial<PhaseDraft>) => void;
  onStatus: (status: PhaseStatus) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onSaveContact: () => void;
}

function PhaseItem({
  phase,
  index,
  count,
  current,
  open,
  contacts,
  errors,
  today,
  namesListId,
  onToggle,
  onUpdate,
  onStatus,
  onMove,
  onRemove,
  onSaveContact,
}: PhaseItemProps) {
  const fieldsId = useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: phase.id });
  const err = (field: string) => errors[`phases.${index}.${field}`];
  const name = phase.name.trim() || 'Fase sem nome';
  const hasError = Object.keys(errors).some((key) => key.startsWith(`phases.${index}.`));
  const contact = contacts.find((c) => c.id === phase.contactId);
  const who = contact ? contact.name.trim() || 'Contato sem nome' : phase.interviewerName.trim();
  const interviewer = contact ? contact.id : phase.typedInterviewer ? OTHER : '';
  const when = [
    phase.date && formatDeadline(phase.date, phase.time || undefined, today),
    phase.deadlineDate &&
      `prazo ${formatDeadline(phase.deadlineDate, phase.deadlineTime || undefined, today)}`,
    who && `com ${who}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const shortDate = phase.date || phase.deadlineDate;

  const expanded = open || hasError;
  const toggleLabel = `${expanded ? 'Fechar' : 'Abrir'} ${name}`;

  return (
    <li
      ref={setNodeRef}
      className="phase-item"
      data-status={phase.status}
      data-current={current || undefined}
      data-open={expanded || undefined}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="phase-dot"
        aria-label={`Arrastar ${name} para mudar a ordem`}
        title="Arraste para mudar a ordem"
        {...attributes}
        {...listeners}
      />
      <div className="phase-body">
        <div className="phase-head">
          <button
            type="button"
            className="phase-toggle"
            aria-expanded={expanded}
            aria-controls={fieldsId}
            onClick={onToggle}
            title={when || undefined}
          >
            <span className="phase-name">
              {index + 1}. {name}
            </span>
            {!expanded && (
              <span className="phase-when">{shortDate ? formatDayMonth(shortDate) : '—'}</span>
            )}
          </button>
          {current && <span className="phase-current">Fase atual</span>}
          <select
            className="phase-status"
            value={phase.status}
            onChange={(e) => onStatus(e.target.value as PhaseStatus)}
            aria-label={`Status de ${name}`}
          >
            {PHASE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PHASE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="phase-chevron"
            aria-hidden
            tabIndex={-1}
            onClick={onToggle}
            title={toggleLabel}
          >
            {expanded ? (
              <ChevronDown size={14} aria-hidden />
            ) : (
              <ChevronRight size={14} aria-hidden />
            )}
          </button>
        </div>

        {expanded && (
          <div className="phase-fields" id={fieldsId}>
            <div className="phase-grid phase-dates">
              <TextField
                label="Data"
                type="date"
                value={phase.date}
                onChange={(date) => onUpdate({ date })}
                error={err('date')}
              />
              <TextField
                label="Hora"
                type="time"
                value={phase.time}
                onChange={(time) => onUpdate({ time })}
                error={err('time')}
              />
              <TextField
                label="Prazo (data)"
                type="date"
                value={phase.deadlineDate}
                onChange={(deadlineDate) => onUpdate({ deadlineDate })}
                error={err('deadlineDate')}
              />
              <TextField
                label="Prazo (hora)"
                type="time"
                value={phase.deadlineTime}
                onChange={(deadlineTime) => onUpdate({ deadlineTime })}
                error={err('deadlineTime')}
              />
            </div>
            <div className="phase-grid">
              <div className="phase-link">
                <TextField
                  label="Link"
                  type="url"
                  inputMode="url"
                  placeholder="https:// (teste, sala da entrevista…)"
                  value={phase.link}
                  onChange={(link) => onUpdate({ link })}
                  error={err('link')}
                />
                {/^https?:\/\/\S+$/i.test(phase.link.trim()) && (
                  <a
                    className="icon-btn"
                    href={phase.link.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir link de ${name}`}
                  >
                    <ExternalLink size={14} aria-hidden />
                  </a>
                )}
              </div>
              <FieldShell label="Quem entrevista">
                {(a11y) => (
                  <select
                    className="input"
                    value={interviewer}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === OTHER) onUpdate({ contactId: '', typedInterviewer: true });
                      else onUpdate({ contactId: value, typedInterviewer: false });
                    }}
                    {...a11y}
                  >
                    <option value="">Ninguém definido</option>
                    {contacts.map((c, i) => (
                      <option key={c.id} value={c.id}>
                        {c.name.trim() || `Contato ${i + 1}`}
                      </option>
                    ))}
                    <option value={OTHER}>Outra pessoa (digitar nome e e-mail)</option>
                  </select>
                )}
              </FieldShell>
            </div>
            {phase.typedInterviewer && !contact && (
              <div className="phase-grid phase-interviewer">
                <TextField
                  label="Nome de quem entrevista"
                  value={phase.interviewerName}
                  onChange={(interviewerName) => onUpdate({ interviewerName })}
                  autoComplete="off"
                  maxLength={120}
                />
                <div className="phase-link">
                  <TextField
                    label="E-mail de quem entrevista"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={phase.interviewerEmail}
                    onChange={(interviewerEmail) => onUpdate({ interviewerEmail })}
                    error={err('interviewerEmail')}
                    maxLength={254}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={onSaveContact}
                    disabled={!phase.interviewerName.trim()}
                  >
                    <UserPlus size={14} aria-hidden />
                    Salvar nos contatos
                  </button>
                </div>
              </div>
            )}
            <div className="phase-grid">
              <TextAreaField
                label="Anotações"
                value={phase.notes}
                onChange={(notes) => onUpdate({ notes })}
                maxLength={2000}
                rows={4}
              />
              <TextAreaField
                label="Resultado ou feedback"
                value={phase.feedback}
                onChange={(feedback) => onUpdate({ feedback })}
                maxLength={2000}
                rows={4}
              />
            </div>
            <div className="phase-grid phase-footer">
              <TextField
                label="Nome da fase"
                list={namesListId}
                value={phase.name}
                onChange={(value) => onUpdate({ name: value })}
                error={err('name')}
                placeholder="Escolha uma sugestão ou digite"
                autoComplete="off"
                maxLength={80}
                required
              />
              <div className="phase-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onMove(-1)}
                  disabled={index === 0}
                  aria-label={`Subir ${name}`}
                >
                  <ArrowUp size={14} aria-hidden />
                  Subir
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onMove(1)}
                  disabled={index === count - 1}
                  aria-label={`Descer ${name}`}
                >
                  <ArrowDown size={14} aria-hidden />
                  Descer
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm phase-remove"
                  onClick={onRemove}
                  aria-label={`Remover ${name}`}
                >
                  <Trash2 size={14} aria-hidden />
                  Remover fase
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
