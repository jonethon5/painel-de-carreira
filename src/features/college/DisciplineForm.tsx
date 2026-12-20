import { useId, useState, type FormEvent } from 'react';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors, parseNumber } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import { disciplineFormSchema } from '../../domain/college';
import {
  DISCIPLINE_BLOCKS,
  DISCIPLINE_STATUS_LABELS,
  DISCIPLINE_STATUSES,
  type DisciplineBlock,
  type DisciplineStatus,
} from '../../domain/enums';
import type { Discipline, DisciplineFields } from '../../domain/types';

interface FormState {
  name: string;
  code: string;
  uta: string;
  block: DisciplineBlock | '';
  phase: string;
  startDate: string;
  endDate: string;
  status: DisciplineStatus;
  finalGrade: string;
  url: string;
  notes: string;
}

const BLOCK_OPTIONS = ['', ...DISCIPLINE_BLOCKS] as const;
const BLOCK_LABELS: Record<(typeof BLOCK_OPTIONS)[number], string> = {
  '': 'Sem bloco',
  A: 'Bloco A',
  B: 'Bloco B',
  C: 'Bloco C',
};

function toState(discipline: Discipline | undefined, phase: string | undefined): FormState {
  return {
    name: discipline?.name ?? '',
    code: discipline?.code ?? '',
    uta: discipline?.uta ?? '',
    block: discipline?.block ?? '',
    phase: discipline?.phase ?? phase ?? '',
    startDate: discipline?.startDate ?? '',
    endDate: discipline?.endDate ?? '',
    status: discipline?.status ?? 'in_progress',
    finalGrade: discipline?.finalGrade?.toString() ?? '',
    url: discipline?.url ?? '',
    notes: discipline?.notes ?? '',
  };
}

function toFields(state: FormState): unknown {
  return {
    name: state.name,
    code: emptyToUndefined(state.code),
    uta: emptyToUndefined(state.uta),
    block: state.block === '' ? undefined : state.block,
    phase: emptyToUndefined(state.phase),
    startDate: emptyToUndefined(state.startDate),
    endDate: emptyToUndefined(state.endDate),
    status: state.status,
    finalGrade: state.status === 'done' ? parseNumber(state.finalGrade) : undefined,
    url: emptyToUndefined(state.url),
    notes: emptyToUndefined(state.notes),
  };
}

interface DisciplineFormProps {
  open: boolean;
  discipline?: Discipline;
  /** Fase atual do curso, sugerida para disciplinas novas. */
  currentPhase?: string;
  onClose: () => void;
  onSubmit: (fields: DisciplineFields) => Promise<void>;
  onDelete?: () => void;
}

export function DisciplineForm(props: DisciplineFormProps) {
  if (!props.open) return null;
  return <DisciplineFormContent key={props.discipline?.id ?? 'new'} {...props} />;
}

function DisciplineFormContent({
  discipline,
  currentPhase,
  onClose,
  onSubmit,
  onDelete,
}: DisciplineFormProps) {
  const formId = useId();
  const [state, setState] = useState(() => toState(discipline, currentPhase));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) => {
      setState((s) => ({ ...s, [key]: value }));
      setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
    };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = disciplineFormSchema.safeParse(toFields(state));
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
      title={discipline ? discipline.name : 'Nova disciplina'}
      onClose={onClose}
      primary={{
        label: discipline ? 'Salvar' : 'Criar disciplina',
        form: formId,
        disabled: saving,
      }}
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
          <p className="form-section">Disciplina</p>
          <TextField
            label="Nome"
            autoFocus={!discipline}
            value={state.name}
            onChange={set('name')}
            error={errors.name}
            placeholder="Ex.: Banco de Dados"
            autoComplete="off"
            maxLength={160}
            required
          />
          <div className="form-row">
            <TextField
              label="Código"
              value={state.code}
              onChange={set('code')}
              error={errors.code}
              placeholder="Ex.: 123456"
              autoComplete="off"
              maxLength={30}
            />
            <SelectField
              label="Bloco"
              value={state.block}
              onChange={set('block')}
              options={BLOCK_OPTIONS}
              labels={BLOCK_LABELS}
            />
          </div>
          <TextField
            label="UTA"
            value={state.uta}
            onChange={set('uta')}
            error={errors.uta}
            placeholder="Unidade temática, ex.: Programação e Dados"
            autoComplete="off"
            maxLength={120}
          />
          <div className="form-row">
            <SelectField
              label="Situação"
              value={state.status}
              onChange={set('status')}
              options={DISCIPLINE_STATUSES}
              labels={DISCIPLINE_STATUS_LABELS}
            />
            <TextField
              label="Fase"
              value={state.phase}
              onChange={set('phase')}
              error={errors.phase}
              placeholder="Ex.: Fase I 2027"
              autoComplete="off"
              maxLength={60}
            />
          </div>
          {state.status === 'done' && (
            <TextField
              label="Nota final"
              inputMode="decimal"
              value={state.finalGrade}
              onChange={set('finalGrade')}
              error={errors.finalGrade}
              placeholder="0 a 100"
              autoComplete="off"
            />
          )}

          <p className="form-section">Período</p>
          <div className="form-row">
            <TextField
              label="Início"
              type="date"
              value={state.startDate}
              onChange={set('startDate')}
              error={errors.startDate}
            />
            <TextField
              label="Fim"
              type="date"
              value={state.endDate}
              onChange={set('endDate')}
              error={errors.endDate}
            />
          </div>
        </div>

        <div className="form-grid">
          <p className="form-section">Detalhes</p>
          <TextField
            label="Link no AVA"
            type="url"
            value={state.url}
            onChange={set('url')}
            error={errors.url}
            placeholder="https://"
            autoComplete="off"
            hint="Atalho para abrir a disciplina no site da faculdade."
          />
          <TextAreaField
            label="Anotações"
            value={state.notes}
            onChange={set('notes')}
            maxLength={5000}
            rows={10}
            hint="Professor, livro da disciplina, regras de nota, o que quiser lembrar."
          />
        </div>
      </form>
    </Panel>
  );
}
