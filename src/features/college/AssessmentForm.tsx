import { useId, useState, type FormEvent } from 'react';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors, parseNumber } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import { assessmentFormSchema } from '../../domain/college';
import {
  ASSESSMENT_CALL_LABELS,
  ASSESSMENT_CALLS,
  ASSESSMENT_TYPE_LABELS,
  ASSIGNMENT_TYPES,
  EXAM_TYPES,
  MODALITIES,
  MODALITY_LABELS,
  type AssessmentCall,
  type AssessmentKind,
  type AssessmentType,
  type Modality,
} from '../../domain/enums';
import type { Assessment, AssessmentFields } from '../../domain/types';

interface FormState {
  type: AssessmentType;
  title: string;
  call: AssessmentCall;
  weight: string;
  attempts: string;
  opensDate: string;
  opensTime: string;
  closesDate: string;
  closesTime: string;
  modality: Modality | '';
  hasCost: boolean;
  willTake: boolean;
  submittedDate: string;
  grade: string;
  notes: string;
}

const MODALITY_OPTIONS = ['', ...MODALITIES] as const;
const MODALITY_OPTION_LABELS: Record<(typeof MODALITY_OPTIONS)[number], string> = {
  '': 'Não sei ainda',
  ...MODALITY_LABELS,
};

/** Chamada que combina com o tipo escolhido (exame e recuperação têm chamada própria). */
function callForType(type: AssessmentType, current: AssessmentCall): AssessmentCall {
  if (type === 'final_exam') return 'final_exam';
  if (type === 'recovery') return 'recovery';
  return current === 'final_exam' || current === 'recovery' ? 'regular' : current;
}

function toState(item: Assessment | undefined, kind: AssessmentKind): FormState {
  return {
    type: item?.type ?? (kind === 'exam' ? 'objective' : 'practical'),
    title: item?.title ?? '',
    call: item?.call ?? 'regular',
    weight: item?.weight?.toString() ?? '',
    attempts: item?.attempts?.toString() ?? '',
    opensDate: item?.opensDate ?? '',
    opensTime: item?.opensTime ?? '',
    closesDate: item?.closesDate ?? '',
    closesTime: item?.closesTime ?? '',
    modality: item?.modality ?? '',
    hasCost: item?.hasCost ?? false,
    willTake: item?.willTake ?? false,
    submittedDate: item?.submittedDate ?? '',
    grade: item?.grade?.toString() ?? '',
    notes: item?.notes ?? '',
  };
}

/** Sem título, usa o tipo (e a chamada, se não for a regular). */
function defaultTitle(state: FormState, kind: AssessmentKind): string {
  const type = ASSESSMENT_TYPE_LABELS[state.type];
  if (kind === 'exam' && state.call === 'second_call') return `${type} (2ª chamada)`;
  return type;
}

function toFields(state: FormState, kind: AssessmentKind, disciplineId: string): unknown {
  const exam = kind === 'exam';
  return {
    disciplineId,
    kind,
    type: state.type,
    title: state.title.trim() || defaultTitle(state, kind),
    call: exam ? state.call : undefined,
    weight: parseNumber(state.weight),
    attempts: exam ? parseNumber(state.attempts) : undefined,
    opensDate: emptyToUndefined(state.opensDate),
    opensTime: emptyToUndefined(state.opensTime),
    closesDate: emptyToUndefined(state.closesDate),
    closesTime: emptyToUndefined(state.closesTime),
    modality: exam && state.modality !== '' ? state.modality : undefined,
    hasCost: exam && state.hasCost ? true : undefined,
    willTake: exam && state.call !== 'regular' && state.willTake ? true : undefined,
    submittedDate: emptyToUndefined(state.submittedDate),
    grade: parseNumber(state.grade),
    notes: emptyToUndefined(state.notes),
  };
}

interface AssessmentFormProps {
  open: boolean;
  kind: AssessmentKind;
  disciplineId: string;
  item?: Assessment;
  onClose: () => void;
  onSubmit: (fields: AssessmentFields) => Promise<void>;
  onDelete?: () => void;
}

export function AssessmentForm(props: AssessmentFormProps) {
  if (!props.open) return null;
  return <AssessmentFormContent key={props.item?.id ?? `new-${props.kind}`} {...props} />;
}

function AssessmentFormContent({
  kind,
  disciplineId,
  item,
  onClose,
  onSubmit,
  onDelete,
}: AssessmentFormProps) {
  const formId = useId();
  const exam = kind === 'exam';
  const [state, setState] = useState(() => toState(item, kind));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) => {
      setState((s) => ({ ...s, [key]: value }));
      setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
    };

  const setType = (type: AssessmentType) =>
    setState((s) => ({ ...s, type, call: exam ? callForType(type, s.call) : s.call }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = assessmentFormSchema.safeParse(toFields(state, kind, disciplineId));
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

  const noun = exam ? 'avaliação' : 'trabalho';

  return (
    <Panel
      open
      title={item ? item.title : exam ? 'Nova avaliação' : 'Novo trabalho'}
      onClose={onClose}
      primary={{ label: item ? 'Salvar' : `Criar ${noun}`, form: formId, disabled: saving }}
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
          <p className="form-section">{exam ? 'Avaliação' : 'Trabalho'}</p>
          <div className="form-row">
            <SelectField
              label="Tipo"
              value={state.type}
              onChange={setType}
              options={exam ? EXAM_TYPES : ASSIGNMENT_TYPES}
              labels={ASSESSMENT_TYPE_LABELS}
            />
            {exam && (
              <SelectField
                label="Chamada"
                value={state.call}
                onChange={set('call')}
                options={ASSESSMENT_CALLS}
                labels={ASSESSMENT_CALL_LABELS}
              />
            )}
          </div>
          <TextField
            label="Título"
            autoFocus={!item}
            value={state.title}
            onChange={set('title')}
            error={errors.title}
            placeholder={defaultTitle(state, kind)}
            hint="Se deixar em branco, usa o tipo."
            autoComplete="off"
            maxLength={160}
          />
          <div className="form-row">
            <TextField
              label="Peso na nota (%)"
              inputMode="decimal"
              value={state.weight}
              onChange={set('weight')}
              error={errors.weight}
              placeholder="Ex.: 30"
              autoComplete="off"
            />
            {exam && (
              <TextField
                label="Tentativas"
                inputMode="numeric"
                value={state.attempts}
                onChange={set('attempts')}
                error={errors.attempts}
                placeholder="Ex.: 3"
                autoComplete="off"
              />
            )}
          </div>
          {exam && state.call !== 'regular' && (
            <label className="check-line">
              <input
                type="checkbox"
                checked={state.willTake}
                onChange={(e) => set('willTake')(e.target.checked)}
              />
              Vou fazer esta chamada (entra nas pendências, no calendário e nos alertas)
            </label>
          )}
          {exam && (
            <div className="form-row">
              <SelectField
                label="Modalidade"
                value={state.modality}
                onChange={set('modality')}
                options={MODALITY_OPTIONS}
                labels={MODALITY_OPTION_LABELS}
              />
              <label className="check-line check-line-field">
                <input
                  type="checkbox"
                  checked={state.hasCost}
                  onChange={(e) => set('hasCost')(e.target.checked)}
                />
                Tem custo (precisa solicitar e pagar)
              </label>
            </div>
          )}

          <p className="form-section">{exam ? 'Janela' : 'Período de entrega'}</p>
          <div className="form-row">
            <TextField
              label="Abre (data)"
              type="date"
              value={state.opensDate}
              onChange={set('opensDate')}
              error={errors.opensDate}
            />
            <TextField
              label="Abre (hora)"
              type="time"
              value={state.opensTime}
              onChange={set('opensTime')}
              error={errors.opensTime}
            />
          </div>
          <div className="form-row">
            <TextField
              label="Fecha (data)"
              type="date"
              value={state.closesDate}
              onChange={set('closesDate')}
              error={errors.closesDate}
            />
            <TextField
              label="Fecha (hora)"
              type="time"
              value={state.closesTime}
              onChange={set('closesTime')}
              error={errors.closesTime}
            />
          </div>
        </div>

        <div className="form-grid">
          <p className="form-section">Entrega e nota</p>
          <div className="form-row">
            <TextField
              label={exam ? 'Feita em' : 'Entregue em'}
              type="date"
              value={state.submittedDate}
              onChange={set('submittedDate')}
              error={errors.submittedDate}
            />
            <TextField
              label="Nota"
              inputMode="decimal"
              value={state.grade}
              onChange={set('grade')}
              error={errors.grade}
              placeholder="0 a 100"
              autoComplete="off"
            />
          </div>
          <TextAreaField
            label="Anotações"
            value={state.notes}
            onChange={set('notes')}
            maxLength={5000}
            rows={8}
            hint="Conteúdo que cai, onde fazer, o que revisar."
          />
        </div>
      </form>
    </Panel>
  );
}
