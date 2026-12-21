import { useId, useState, type FormEvent } from 'react';
import { useConfirm } from '../../app/contexts';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import { TabPanel, Tabs, type TabItem } from '../../components/Tabs';
import { applicationFormSchema } from '../../domain/applications';
import { currentPhase } from '../../domain/phases';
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
import { ResumeMatchView } from '../resumes/ResumeMatchPanel';
import { ResumePicker } from '../resumes/ResumePicker';
import { useResumeMatch } from '../resumes/useResumeMatch';
import { ApplicationContacts } from './ApplicationContacts';
import { ApplicationPhases } from './ApplicationPhases';
import {
  fromContactDraft,
  fromPhaseDraft,
  phaseView,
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

type FormTab = 'detalhes' | 'curriculo' | 'fases' | 'contatos';
const FORM_TABS: readonly FormTab[] = ['detalhes', 'curriculo', 'fases', 'contatos'];
const TAB_STORAGE_KEY = 'painel:candidatura-aba';

/** Última aba aberta nesta sessão do navegador. */
function lastTab(): FormTab {
  try {
    const saved = sessionStorage.getItem(TAB_STORAGE_KEY);
    return FORM_TABS.find((t) => t === saved) ?? 'detalhes';
  } catch {
    return 'detalhes';
  }
}

function rememberTab(tab: FormTab) {
  try {
    sessionStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // Sem sessionStorage (modo privado restrito): só não lembra.
  }
}

/** Aba onde fica cada campo com erro. */
function tabOfField(key: string): FormTab {
  if (key === 'processEmail' || key.startsWith('contacts')) return 'contatos';
  if (key.startsWith('phases')) return 'fases';
  if (key === 'jobDescription' || key === 'resumeId') return 'curriculo';
  return 'detalhes';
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
  // Nova candidatura sempre começa em Detalhes; ao editar, volta para a última aba usada.
  const [tab, setTabState] = useState<FormTab>(() => (application ? lastTab() : 'detalhes'));
  const confirm = useConfirm();
  const tabsId = useId();
  const match = useResumeMatch(state.jobDescription, state.resumeId);

  const setTab = (next: FormTab) => {
    setTabState(next);
    rememberTab(next);
  };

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
      const found = issuesToErrors(result.error.issues);
      setErrors(found);
      // Mostra a aba do primeiro erro (fica na atual se ela também tem erro).
      const tabs = Object.keys(found).map(tabOfField);
      const first = tabs[0];
      if (first && !tabs.includes(tab)) setTab(first);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(result.data);
    } finally {
      setSaving(false);
    }
  };

  const phases = state.phases.map(phaseView);
  const progress = currentPhase(phases);
  const tabs: TabItem<FormTab>[] = [
    { id: 'detalhes', label: 'Detalhes' },
    {
      id: 'curriculo',
      label: 'Currículo × vaga',
      badge: match.score !== null && match.report ? `${match.score}%` : undefined,
      badgeLabel: match.score !== null ? `aderência de ${match.score}%` : undefined,
    },
    {
      id: 'fases',
      label: 'Fases',
      badge: progress ? `${progress.passed}/${progress.total}` : undefined,
      badgeLabel: progress ? `${progress.passed} de ${progress.total} fases concluídas` : undefined,
    },
    {
      id: 'contatos',
      label: 'Contatos',
      badge: state.contacts.length > 0 ? String(state.contacts.length) : undefined,
      badgeLabel: state.contacts.length === 1 ? '1 contato' : `${state.contacts.length} contatos`,
    },
  ];
  const errorTabs = new Set(
    Object.entries(errors)
      .filter(([, message]) => message)
      .map(([key]) => tabOfField(key)),
  );

  return (
    <Panel
      open
      wide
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
      subheader={
        <Tabs
          idPrefix={tabsId}
          label="Partes da candidatura"
          tabs={tabs.map((t) =>
            errorTabs.has(t.id) && t.id !== tab
              ? { ...t, badge: '!', badgeLabel: 'tem campo para corrigir' }
              : t,
          )}
          active={tab}
          onChange={setTab}
        />
      }
    >
      <form id={formId} className="app-form" onSubmit={submit} noValidate>
        <TabPanel idPrefix={tabsId} id="detalhes" active={tab === 'detalhes'} className="app-tab">
          <div className="app-columns">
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
            </div>

            <div className="form-grid">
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
                  title="Preenchida sozinha ao marcar como Aplicada"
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
            </div>
          </div>
        </TabPanel>

        <TabPanel idPrefix={tabsId} id="curriculo" active={tab === 'curriculo'} className="app-tab">
          <div className="form-grid">
            <ResumePicker value={state.resumeId} onChange={set('resumeId')} />
            <div className="job-description">
              <TextAreaField
                label="Descrição da vaga"
                value={state.jobDescription}
                onChange={set('jobDescription')}
                maxLength={20000}
                rows={3}
              />
            </div>
            <ResumeMatchView
              match={match}
              jobDescription={state.jobDescription}
              resumeId={state.resumeId}
              company={state.company}
              role={state.role}
              onPickResume={set('resumeId')}
              people={{ contacts: state.contacts, processEmail: state.processEmail }}
            />
          </div>
        </TabPanel>

        <TabPanel idPrefix={tabsId} id="fases" active={tab === 'fases'} className="app-tab">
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
        </TabPanel>

        <TabPanel idPrefix={tabsId} id="contatos" active={tab === 'contatos'} className="app-tab">
          <ApplicationContacts
            contacts={state.contacts}
            processEmail={state.processEmail}
            errors={errors}
            onChange={setList('contacts')}
            onProcessEmailChange={set('processEmail')}
          />
        </TabPanel>
      </form>
    </Panel>
  );
}
