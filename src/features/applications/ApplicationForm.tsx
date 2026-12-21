import { useId, useState, type FormEvent } from 'react';
import { useConfirm } from '../../app/contexts';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import { applicationFormSchema } from '../../domain/applications';
import {
  APPLICATION_SOURCE_LABELS,
  APPLICATION_SOURCES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUSES,
  APPLICATION_TYPE_LABELS,
  APPLICATION_TYPES,
  CLOSE_REASON_LABELS,
  CLOSE_REASONS,
  WORK_MODEL_LABELS,
  WORK_MODELS,
  type ApplicationSource,
  type ApplicationStatus,
  type ApplicationType,
  type CloseReason,
  type WorkModel,
} from '../../domain/enums';
import type { Application, ApplicationFields } from '../../domain/types';
import { ResumeMatchPanel } from '../resumes/ResumeMatchPanel';
import { ResumePicker } from '../resumes/ResumePicker';
import { ApplicationContacts } from './ApplicationContacts';
import { ApplicationPhases } from './ApplicationPhases';
import {
  fromContactDraft,
  fromPhaseDraft,
  toContactDraft,
  toPhaseDraft,
  type ContactDraft,
  type PhaseDraft,
} from './processDrafts';

interface FormState {
  company: string;
  role: string;
  url: string;
  source: ApplicationSource;
  type: ApplicationType;
  workModel: WorkModel;
  location: string;
  status: ApplicationStatus;
  appliedDate: string;
  deadlineDate: string;
  deadlineTime: string;
  salaryExpectation: string;
  referral: string;
  closeReason: CloseReason | '';
  notes: string;
  jobDescription: string;
  resumeId: string;
  processEmail: string;
  contacts: ContactDraft[];
  phases: PhaseDraft[];
}

function toState(app: Application | undefined, defaults: Partial<FormState>): FormState {
  return {
    company: app?.company ?? '',
    role: app?.role ?? '',
    url: app?.url ?? '',
    source: app?.source ?? 'linkedin',
    type: app?.type ?? 'junior',
    workModel: app?.workModel ?? 'remote',
    location: app?.location ?? '',
    status: app?.status ?? 'to_apply',
    appliedDate: app?.appliedDate ?? '',
    deadlineDate: app?.deadlineDate ?? '',
    deadlineTime: app?.deadlineTime ?? '',
    salaryExpectation: app?.salaryExpectation ?? '',
    referral: app?.referral ?? '',
    closeReason: app?.closeReason ?? '',
    notes: app?.notes ?? '',
    jobDescription: app?.jobDescription ?? '',
    resumeId: app?.resumeId ?? '',
    processEmail: app?.processEmail ?? '',
    contacts: (app?.contacts ?? []).map(toContactDraft),
    phases: (app?.phases ?? []).map(toPhaseDraft),
    ...defaults,
  };
}

function toFields(state: FormState): unknown {
  return {
    company: state.company,
    role: state.role,
    url: emptyToUndefined(state.url),
    source: state.source,
    type: state.type,
    workModel: state.workModel,
    location: emptyToUndefined(state.location),
    status: state.status,
    appliedDate: emptyToUndefined(state.appliedDate),
    deadlineDate: emptyToUndefined(state.deadlineDate),
    deadlineTime: emptyToUndefined(state.deadlineTime),
    salaryExpectation: emptyToUndefined(state.salaryExpectation),
    referral: emptyToUndefined(state.referral),
    closeReason: state.status === 'closed' ? emptyToUndefined(state.closeReason) : undefined,
    notes: emptyToUndefined(state.notes),
    jobDescription: emptyToUndefined(state.jobDescription),
    resumeId: emptyToUndefined(state.resumeId),
    processEmail: emptyToUndefined(state.processEmail),
    contacts: state.contacts.map(fromContactDraft),
    phases: state.phases.map((phase) =>
      fromPhaseDraft(phase, new Set(state.contacts.map((c) => c.id))),
    ),
  };
}

interface ApplicationFormProps {
  open: boolean;
  today: string;
  application?: Application;
  defaults?: Partial<FormState>;
  onClose: () => void;
  onSubmit: (fields: ApplicationFields) => Promise<void>;
  onDelete?: () => void;
}

export function ApplicationForm(props: ApplicationFormProps) {
  if (!props.open) return null;
  // A chave reinicia o estado ao trocar de registro.
  return <ApplicationFormContent key={props.application?.id ?? 'new'} {...props} />;
}

function ApplicationFormContent({
  today,
  application,
  defaults,
  onClose,
  onSubmit,
  onDelete,
}: ApplicationFormProps) {
  const formId = useId();
  const [state, setState] = useState(() => toState(application, defaults ?? {}));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const confirm = useConfirm();

  const set =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) => {
      setState((s) => ({ ...s, [key]: value }));
      setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
    };

  /** Listas mudaram: some com os erros delas (voltam ao salvar, se ainda valerem). */
  const setList =
    <K extends 'contacts' | 'phases'>(key: K) =>
    (value: FormState[K]) => {
      setState((s) => ({ ...s, [key]: value }));
      setErrors((e) =>
        Object.fromEntries(
          Object.entries(e).filter(([k]) => k !== key && !k.startsWith(`${key}.`)),
        ),
      );
    };

  /** Fase reprovada: pergunta antes de encerrar; nunca muda o status sozinho. */
  const askToClose = async () => {
    if (state.status === 'closed') return;
    const ok = await confirm({
      title: 'Encerrar a candidatura?',
      message:
        'Você marcou uma fase como Reprovada. Quer mudar o status para Encerrada, com o motivo Recusado? Dá para mudar de novo depois.',
      confirmLabel: 'Encerrar',
      cancelLabel: 'Manter como está',
    });
    if (!ok) return;
    setState((s) => ({ ...s, status: 'closed', closeReason: s.closeReason || 'rejected' }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = applicationFormSchema.safeParse(toFields(state));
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
      title={application ? `${application.company} · ${application.role}` : 'Nova candidatura'}
      onClose={onClose}
      primary={{
        label: application ? 'Salvar' : 'Criar candidatura',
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
          <p className="form-section">Vaga</p>
          <TextField
            label="Empresa"
            autoFocus={!application}
            value={state.company}
            onChange={set('company')}
            error={errors.company}
            autoComplete="off"
            maxLength={120}
            required
          />
          <TextField
            label="Vaga"
            value={state.role}
            onChange={set('role')}
            error={errors.role}
            autoComplete="off"
            maxLength={160}
            required
          />
          <TextField
            label="Link da vaga"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={state.url}
            onChange={set('url')}
            error={errors.url}
          />
          <div className="form-row">
            <SelectField
              label="Fonte"
              value={state.source}
              onChange={set('source')}
              options={APPLICATION_SOURCES}
              labels={APPLICATION_SOURCE_LABELS}
            />
            <SelectField
              label="Tipo"
              value={state.type}
              onChange={set('type')}
              options={APPLICATION_TYPES}
              labels={APPLICATION_TYPE_LABELS}
            />
          </div>
          <div className="form-row">
            <SelectField
              label="Modelo"
              value={state.workModel}
              onChange={set('workModel')}
              options={WORK_MODELS}
              labels={WORK_MODEL_LABELS}
            />
            <TextField
              label="Local"
              value={state.location}
              onChange={set('location')}
              maxLength={120}
            />
          </div>

          <p className="form-section">Andamento</p>
          <div className="form-row">
            <SelectField
              label="Status"
              value={state.status}
              onChange={set('status')}
              options={APPLICATION_STATUSES}
              labels={APPLICATION_STATUS_LABELS}
            />
            <TextField
              label="Data da candidatura"
              type="date"
              value={state.appliedDate}
              onChange={set('appliedDate')}
              error={errors.appliedDate}
            />
          </div>
          {state.status === 'closed' && (
            <SelectField
              label="Motivo do encerramento"
              value={state.closeReason}
              placeholder="Escolha o motivo"
              onChange={set('closeReason')}
              options={CLOSE_REASONS}
              labels={CLOSE_REASON_LABELS}
              error={errors.closeReason}
            />
          )}
          <div className="form-row">
            <TextField
              label="Prazo (data)"
              type="date"
              value={state.deadlineDate}
              onChange={set('deadlineDate')}
              error={errors.deadlineDate}
            />
            <TextField
              label="Prazo (hora)"
              type="time"
              value={state.deadlineTime}
              onChange={set('deadlineTime')}
              error={errors.deadlineTime}
            />
          </div>
          <span className="field-hint">
            A data da candidatura é preenchida sozinha quando você marca como Aplicada.
          </span>
        </div>

        <div className="form-grid">
          <p className="form-section">Currículo</p>
          <ResumePicker value={state.resumeId} onChange={set('resumeId')} />

          <p className="form-section">Detalhes</p>
          <div className="form-row">
            <TextField
              label="Pretensão informada"
              value={state.salaryExpectation}
              onChange={set('salaryExpectation')}
              placeholder="Ex.: R$ 2.500"
              maxLength={120}
            />
            <TextField
              label="Indicação"
              value={state.referral}
              onChange={set('referral')}
              placeholder="Quem indicou"
              maxLength={120}
            />
          </div>
          <TextAreaField
            label="Anotações"
            value={state.notes}
            onChange={set('notes')}
            maxLength={5000}
          />
          <TextAreaField
            label="Descrição da vaga"
            value={state.jobDescription}
            onChange={set('jobDescription')}
            maxLength={20000}
            rows={7}
            hint="Cole o texto do anúncio. Serve para comparar com o seu currículo."
          />
          <ResumeMatchPanel
            jobDescription={state.jobDescription}
            resumeId={state.resumeId}
            company={state.company}
            role={state.role}
            onPickResume={set('resumeId')}
            people={{ contacts: state.contacts, processEmail: state.processEmail }}
          />
        </div>

        <div className="process-columns">
          <ApplicationPhases
            phases={state.phases}
            contacts={state.contacts}
            errors={errors}
            today={today}
            inInterview={state.status === 'interview'}
            onChange={setList('phases')}
            onContactsChange={setList('contacts')}
            onRejected={() => void askToClose()}
            onKeepInterview={() => set('status')('interview')}
          />
          <ApplicationContacts
            contacts={state.contacts}
            processEmail={state.processEmail}
            errors={errors}
            onChange={setList('contacts')}
            onProcessEmailChange={set('processEmail')}
          />
        </div>
      </form>
    </Panel>
  );
}
