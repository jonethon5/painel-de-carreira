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
});

const STATUSES_THAT_MEAN_APPLIED: ApplicationStatus[] = ['applied', 'interview'];

/** Monta uma candidatura nova a partir do formulário. */
export function newApplication(fields: ApplicationFields, now: Date): NewEntity<Application> {
  const appliedDate =
    fields.appliedDate ??
    (STATUSES_THAT_MEAN_APPLIED.includes(fields.status) ? toLocalDate(now) : undefined);
  return {
    ...fields,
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

/** A candidatura foi de fato enviada (tem data de candidatura). */
export function wasApplied(app: Pick<Application, 'appliedDate'>): boolean {
  return Boolean(app.appliedDate);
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
