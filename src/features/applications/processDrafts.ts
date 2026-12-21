import { emptyToUndefined } from '../../components/formUtils';
import type { ContactRole, PhaseStatus } from '../../domain/enums';
import type { ApplicationContact, ApplicationPhase } from '../../domain/types';

/** Contato como fica no formulário: tudo texto, vazio quando não preenchido. */
export interface ContactDraft {
  id: string;
  name: string;
  role: ContactRole;
  email: string;
  phone: string;
  linkedin: string;
  note: string;
}

/** Fase como fica no formulário. */
export interface PhaseDraft {
  id: string;
  name: string;
  status: PhaseStatus;
  date: string;
  time: string;
  deadlineDate: string;
  deadlineTime: string;
  link: string;
  contactId: string;
  interviewerName: string;
  interviewerEmail: string;
  notes: string;
  feedback: string;
  /** Só na tela: "Outra pessoa" escolhida em Quem entrevista. */
  typedInterviewer: boolean;
}

export function toContactDraft(contact?: Partial<ApplicationContact>): ContactDraft {
  return {
    id: contact?.id ?? crypto.randomUUID(),
    name: contact?.name ?? '',
    role: contact?.role ?? 'recruiter',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    linkedin: contact?.linkedin ?? '',
    note: contact?.note ?? '',
  };
}

export function toPhaseDraft(phase?: Partial<ApplicationPhase>): PhaseDraft {
  return {
    id: phase?.id ?? crypto.randomUUID(),
    name: phase?.name ?? '',
    status: phase?.status ?? 'pending',
    date: phase?.date ?? '',
    time: phase?.time ?? '',
    deadlineDate: phase?.deadlineDate ?? '',
    deadlineTime: phase?.deadlineTime ?? '',
    link: phase?.link ?? '',
    contactId: phase?.contactId ?? '',
    interviewerName: phase?.interviewerName ?? '',
    interviewerEmail: phase?.interviewerEmail ?? '',
    notes: phase?.notes ?? '',
    feedback: phase?.feedback ?? '',
    typedInterviewer:
      !phase?.contactId && Boolean(phase?.interviewerName ?? phase?.interviewerEmail),
  };
}

export function fromContactDraft(draft: ContactDraft): unknown {
  return {
    id: draft.id,
    name: draft.name,
    role: draft.role,
    email: emptyToUndefined(draft.email),
    phone: emptyToUndefined(draft.phone),
    linkedin: emptyToUndefined(draft.linkedin),
    note: emptyToUndefined(draft.note),
  };
}

export function fromPhaseDraft(draft: PhaseDraft, contactIds: ReadonlySet<string>): unknown {
  // Contato removido da lista: a fase deixa de apontar para ele.
  const contactId = contactIds.has(draft.contactId) ? draft.contactId : undefined;
  const typed = !contactId && draft.typedInterviewer;
  return {
    id: draft.id,
    name: draft.name,
    status: draft.status,
    date: emptyToUndefined(draft.date),
    time: emptyToUndefined(draft.time),
    deadlineDate: emptyToUndefined(draft.deadlineDate),
    deadlineTime: emptyToUndefined(draft.deadlineTime),
    link: emptyToUndefined(draft.link),
    contactId,
    interviewerName: typed ? emptyToUndefined(draft.interviewerName) : undefined,
    interviewerEmail: typed ? emptyToUndefined(draft.interviewerEmail) : undefined,
    notes: emptyToUndefined(draft.notes),
    feedback: emptyToUndefined(draft.feedback),
  };
}

/** Rascunho no formato do domínio, para cálculos como "Fase atual". */
export function phaseView(draft: PhaseDraft): ApplicationPhase {
  return { id: draft.id, name: draft.name, status: draft.status };
}
