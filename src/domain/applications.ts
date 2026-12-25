import { toLocalDate } from './dates';
import type { ApplicationStatus, CloseReason } from './enums';
import { applicationFieldsSchema } from './schemas';
import type { Application, ApplicationFields, EntityPatch, NewEntity } from './types';

/** Validação do formulário: regras que dependem de mais de um campo. */
export const applicationFormSchema = applicationFieldsSchema.superRefine((value, ctx) => {
  if (value.status === 'closed' && !value.closeReason) {
    ctx.addIssue({
      code: 'custom',
      path: ['closeReason'],
      message: 'Informe o motivo do encerramento',
    });
  }
  if (value.deadlineTime && !value.deadlineDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['deadlineDate'],
      message: 'Informe a data do prazo',
    });
  }
  value.phases.forEach((phase, index) => {
    if (phase.time && !phase.date) {
      ctx.addIssue({ code: 'custom', path: ['phases', index, 'date'], message: 'Informe a data' });
    }
    if (phase.deadlineTime && !phase.deadlineDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['phases', index, 'deadlineDate'],
        message: 'Informe a data do prazo',
      });
    }
  });
});

const STATUSES_THAT_MEAN_APPLIED: ApplicationStatus[] = ['applied', 'interview'];

/** Monta uma candidatura nova a partir do formulário. */
/** Campos para criar uma candidatura: contatos e fases são opcionais e começam vazios. */
export type NewApplicationFields = Omit<ApplicationFields, 'contacts' | 'phases'> &
  Partial<Pick<ApplicationFields, 'contacts' | 'phases'>>;

export function newApplication(fields: NewApplicationFields, now: Date): NewEntity<Application> {
  const appliedDate =
    fields.appliedDate ??
    (STATUSES_THAT_MEAN_APPLIED.includes(fields.status) ? toLocalDate(now) : undefined);
  return {
    ...fields,
    contacts: fields.contacts ?? [],
    phases: fields.phases ?? [],
    appliedDate,
    closeReason: fields.status === 'closed' ? fields.closeReason : undefined,
    statusHistory: [{ status: fields.status, at: now.toISOString() }],
  };
}

/**
 * Alterações ao mudar o status de uma candidatura:
 * registra no histórico, preenche a data da candidatura ao aplicar
 * e exige o motivo ao encerrar.
 */
export function applicationStatusPatch(
  app: Pick<Application, 'status' | 'appliedDate' | 'statusHistory'>,
  next: ApplicationStatus,
  now: Date,
  closeReason?: CloseReason,
): EntityPatch<Application> {
  if (next === 'closed' && !closeReason) {
    throw new Error('Encerrar uma candidatura exige um motivo.');
  }
  if (app.status === next) {
    return next === 'closed' ? { closeReason } : {};
  }
  const patch: EntityPatch<Application> = {
    status: next,
    statusHistory: [...app.statusHistory, { status: next, at: now.toISOString() }],
    closeReason: next === 'closed' ? closeReason : undefined,
  };
  if (STATUSES_THAT_MEAN_APPLIED.includes(next) && !app.appliedDate) {
    patch.appliedDate = toLocalDate(now);
  }
  return patch;
}

/** Encerramentos que só acontecem depois de enviar: a empresa recusou ou sumiu. */
const CLOSED_AFTER_SENDING: readonly CloseReason[] = ['rejected', 'no_response'];
/**
 * Encerramentos por exigência da vaga: contam como enviada só se a candidatura não passou por
 * "A aplicar" (aí foi você quem desistiu ao ler a vaga, sem enviar).
 */
const CLOSED_BY_REQUIREMENT: readonly CloseReason[] = [
  'more_experience',
  'graduation_required',
  'bachelor_required',
];

/**
 * A candidatura foi de fato enviada: tem data de envio, já esteve em Aplicada ou
 * Teste/Entrevista, ou foi encerrada com um motivo que só existe depois de enviar (útil para
 * vagas cadastradas já encerradas, sem a data).
 */
export function wasApplied(
  app: Pick<Application, 'appliedDate' | 'status' | 'statusHistory' | 'closeReason'>,
): boolean {
  if (app.appliedDate) return true;
  if (STATUSES_THAT_MEAN_APPLIED.includes(app.status)) return true;
  if (app.statusHistory.some((c) => STATUSES_THAT_MEAN_APPLIED.includes(c.status))) return true;
  if (app.status !== 'closed' || !app.closeReason) return false;
  if (CLOSED_AFTER_SENDING.includes(app.closeReason)) return true;
  return (
    CLOSED_BY_REQUIREMENT.includes(app.closeReason) &&
    !app.statusHistory.some((c) => c.status === 'to_apply')
  );
}

/** Chegou a Teste/Entrevista em algum momento, mesmo que já esteja encerrada. */
export function reachedInterview(app: Pick<Application, 'status' | 'statusHistory'>): boolean {
  return app.status === 'interview' || app.statusHistory.some((c) => c.status === 'interview');
}

/** Texto que a busca considera. */
export function applicationSearchText(app: Application): string {
  return [app.company, app.role, app.location, app.notes, app.referral]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('pt-BR');
}

/** Remove acentos e caixa para a busca achar "estagio" em "Estágio". */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export interface ApplicationFilters {
  query: string;
  sources: string[];
  types: string[];
}

export function filterApplications(apps: Application[], filters: ApplicationFilters) {
  const query = normalizeSearch(filters.query);
  return apps.filter((app) => {
    if (filters.sources.length && !filters.sources.includes(app.source)) return false;
    if (filters.types.length && !filters.types.includes(app.type)) return false;
    if (query && !normalizeSearch(applicationSearchText(app)).includes(query)) return false;
    return true;
  });
}

/**
 * Migração das candidaturas antigas (antes de contatos e fases): ganham listas vazias e
 * nada mais muda. Uma candidatura em Teste/Entrevista não ganha fases inventadas.
 */
export function withProcessLists<T extends object>(
  record: T,
): T & { contacts: unknown[]; phases: unknown[] } {
  const value = record as T & { contacts?: unknown; phases?: unknown };
  return {
    ...record,
    contacts: Array.isArray(value.contacts) ? value.contacts : [],
    phases: Array.isArray(value.phases) ? value.phases : [],
  };
}
