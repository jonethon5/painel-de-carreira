import { useId, useState, type FormEvent } from 'react';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import {
  RECURRENCE_LABELS,
  RECURRENCES,
  TASK_CATEGORIES,
  TASK_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type Recurrence,
  type TaskCategory,
  type TaskStatus,
} from '../../domain/enums';
import { parseTags, taskFormSchema } from '../../domain/tasks';
import type { Task, TaskFields } from '../../domain/types';

export interface TaskFormState {
  title: string;
  description: string;
  category: TaskCategory;
  status: TaskStatus;
  dueDate: string;
  dueTime: string;
  tags: string;
  recurrence: Recurrence;
}

function toState(task: Task | undefined, defaults: Partial<TaskFormState>): TaskFormState {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    category: task?.category ?? 'study',
    status: task?.status ?? 'todo',
    dueDate: task?.dueDate ?? '',
    dueTime: task?.dueTime ?? '',
    tags: task?.tags.join(', ') ?? '',
    recurrence: task?.recurrence ?? 'none',
    ...defaults,
  };
}

/** Campos que o formulário não mostra são mantidos como estão na tarefa. */
function toFields(state: TaskFormState, task: Task | undefined): unknown {
  return {
    title: state.title,
    description: emptyToUndefined(state.description),
    category: state.category,
    status: state.status,
    dueDate: emptyToUndefined(state.dueDate),
    dueTime: emptyToUndefined(state.dueTime),
    tags: parseTags(state.tags),
    recurrence: state.recurrence,
    completedAt: task?.completedAt,
    reviewOf: task?.reviewOf,
    nextOccurrenceId: task?.nextOccurrenceId,
    topicId: task?.topicId,
  };
}

interface TaskFormProps {
  open: boolean;
  task?: Task;
  /** Tarefa original, quando esta é uma revisão. */
  reviewOfTitle?: string;
  defaults?: Partial<TaskFormState>;
  onClose: () => void;
  onSubmit: (fields: TaskFields) => Promise<void>;
  onDelete?: () => void;
}

export function TaskForm(props: TaskFormProps) {
  if (!props.open) return null;
  return <TaskFormContent key={props.task?.id ?? 'new'} {...props} />;
}

function TaskFormContent({
  task,
  reviewOfTitle,
  defaults,
  onClose,
  onSubmit,
  onDelete,
}: TaskFormProps) {
  const formId = useId();
  const [state, setState] = useState(() => toState(task, defaults ?? {}));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set =
    <K extends keyof TaskFormState>(key: K) =>
    (value: TaskFormState[K]) => {
      setState((s) => ({ ...s, [key]: value }));
      setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
    };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = taskFormSchema.safeParse(toFields(state, task));
    if (!result.success) {
      setErrors(issuesToErrors(result.error.issues));
      return;
    }
    setSaving(true);
    try {
      await onSubmit(result.data);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      open
      title={task ? task.title : 'Nova tarefa'}
      onClose={onClose}
      primary={{ label: task ? 'Salvar' : 'Criar tarefa', form: formId, disabled: saving }}
      footerStart={
        onDelete && (
          <button type="button" className="btn btn-danger" onClick={onDelete}>
            Excluir
          </button>
        )
      }
    >
      <form id={formId} className="form-columns" onSubmit={submit} noValidate>
        <div className="form-grid">
          <p className="form-section">Tarefa</p>
          <TextField
            label="Título"
            autoFocus={!task}
            value={state.title}
            onChange={set('title')}
            error={errors.title}
            placeholder="Ex.: Praticar for-each em Java"
            autoComplete="off"
            maxLength={200}
            required
          />
          <div className="form-row">
            <SelectField
              label="Categoria"
              value={state.category}
              onChange={set('category')}
              options={TASK_CATEGORIES}
              labels={TASK_CATEGORY_LABELS}
            />
            <SelectField
              label="Status"
              value={state.status}
              onChange={set('status')}
              options={TASK_STATUSES}
              labels={TASK_STATUS_LABELS}
            />
          </div>
          <TextField
            label="Tags"
            value={state.tags}
            onChange={set('tags')}
            placeholder="java, sql, git"
            hint="Separe por vírgula."
            autoComplete="off"
          />
          {reviewOfTitle && <p className="field-hint">Revisão de: {reviewOfTitle}</p>}

          <p className="form-section">Prazo</p>
          <div className="form-row">
            <TextField
              label="Entrega (data)"
              type="date"
              value={state.dueDate}
              onChange={set('dueDate')}
              error={errors.dueDate}
            />
            <TextField
              label="Entrega (hora)"
              type="time"
              value={state.dueTime}
              onChange={set('dueTime')}
              error={errors.dueTime}
            />
          </div>
          <SelectField
            label="Repetição"
            value={state.recurrence}
            onChange={set('recurrence')}
            options={RECURRENCES}
            labels={RECURRENCE_LABELS}
            hint="Ao concluir, a próxima é criada sozinha com a nova data."
          />
        </div>

        <div className="form-grid">
          <p className="form-section">Detalhes</p>
          <TextAreaField
            label="Descrição"
            value={state.description}
            onChange={set('description')}
            maxLength={5000}
            rows={12}
            hint="O que fazer, links, anotações."
          />
        </div>
      </form>
    </Panel>
  );
}
