import {
  redactContacts,
  reportJson,
  resumeTailorPrompt,
  type ResumeMatchReport,
} from './resumeMatch';
import type { ApplicationContact } from './types';

/** Contatos e e-mails da vaga ficam só no aparelho e no backup: nada disso é copiado. */

export function newContact(id: string = crypto.randomUUID()): ApplicationContact {
  return { id, name: '', role: 'recruiter' };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Link do LinkedIn clicável, mesmo quando foi digitado sem "https://". */
export function linkedinHref(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  if (/^https?:\/\//i.test(text)) return text;
  if (/linkedin\.com\//i.test(text)) return `https://${text.replace(/^\/+/, '')}`;
  return undefined;
}

/**
 * Tira do texto os contatos da vaga (nome, e-mail, telefone, LinkedIn), o e-mail do processo
 * e qualquer outro e-mail ou telefone.
 */
export function redactPeople(
  text: string,
  contacts: readonly Partial<ApplicationContact>[] = [],
  processEmail?: string,
): string {
  let out = text;
  const secrets = [processEmail, ...contacts.flatMap((c) => [c.email, c.phone, c.linkedin])].filter(
    (value): value is string => Boolean(value?.trim()),
  );
  for (const secret of secrets) {
    out = out.replace(new RegExp(escape(secret.trim()), 'gi'), '[contato]');
  }
  for (const contact of contacts) {
    const name = contact.name?.trim();
    if (!name || name.length < 3) continue;
    out = out.replace(new RegExp(`(?<![\\p{L}])${escape(name)}(?![\\p{L}])`, 'giu'), '[contato]');
  }
  return redactContacts(out);
}

/** Pessoas de uma candidatura, para tirar dos textos copiados. */
export interface PeopleToHide {
  contacts: readonly Partial<ApplicationContact>[];
  processEmail?: string;
}

/** "Copiar pedido para ajustar o currículo" sem contatos, e-mails nem telefones. */
export function tailorPromptWithoutPeople(
  job: Parameters<typeof resumeTailorPrompt>[0],
  resumeText: string,
  report: ResumeMatchReport,
  people: PeopleToHide,
): string {
  return redactPeople(
    resumeTailorPrompt(job, resumeText, report),
    people.contacts,
    people.processEmail,
  );
}

/** "Copiar análise (JSON)" sem contatos, e-mails nem telefones. */
export function reportJsonWithoutPeople(report: ResumeMatchReport, people: PeopleToHide): string {
  // Troca dentro das strings do JSON: o resultado continua um JSON válido.
  return redactPeople(reportJson(report), people.contacts, people.processEmail);
}
