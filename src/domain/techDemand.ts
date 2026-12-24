/**
 * O que as vagas pedem e o currículo ainda não mostra: soma o Currículo × vaga de todas as
 * candidaturas com descrição. Tudo no aparelho, com a mesma comparação da tela da vaga.
 */
import { resumeMatch, type MatchItem, type ResumeMatchReport } from './resumeMatch';
import type { Application, Resume } from './types';

export type DemandScope = 'all' | 'open';

export interface TechDemand {
  name: string;
  /** Em quantas vagas aparece (exigido ou desejável). */
  jobs: number;
  /** Em quantas aparece como exigido. */
  required: number;
  /** Vagas em que o currículo não mostra (nota 0). */
  missing: number;
  /** Vagas em que aparece só em parte (nota 0,5). */
  partial: number;
  /** Vagas em que o currículo já cobre (nota 1). */
  covered: number;
  /** Peso para ordenar: exigido vale 1, desejável 0,5; quanto menos coberto, mais pesa. */
  weight: number;
}

export interface TechDemandReport {
  /** Vagas com descrição em que a comparação achou tecnologias. */
  jobs: number;
  /** Candidaturas do escopo sem descrição da vaga. */
  withoutDescription: number;
  /** Há currículo com texto para comparar. */
  hasResume: boolean;
  /** O que falta ou está parcial, do que mais pesa ao que menos pesa. */
  gaps: TechDemand[];
  /** O que mais aparece e o currículo já cobre na maioria das vagas. */
  strengths: TechDemand[];
}

const inScope = (app: Application, scope: DemandScope) =>
  scope === 'all' || app.status !== 'closed';

/**
 * Comparação de uma vaga: com o currículo escolhido na candidatura (se tiver texto) ou, sem
 * ele, com a versão que mais combina. Sem nenhum currículo com texto, compara com texto vazio
 * (todas as notas 0), só para saber o que a vaga pede.
 */
function reportFor(app: Application, withText: readonly Resume[]): ResumeMatchReport | null {
  const job = app.jobDescription?.trim();
  if (!job) return null;
  const chosen = withText.find((r) => r.id === app.resumeId);
  if (chosen?.text) return resumeMatch(job, chosen.text);
  let best: ResumeMatchReport | null = null;
  for (const resume of withText) {
    const report = resumeMatch(job, resume.text ?? '');
    if (report.percentual === null) return report;
    if (!best || (report.percentual ?? 0) > (best.percentual ?? 0)) best = report;
  }
  return best ?? resumeMatch(job, '');
}

export function techDemand(
  applications: readonly Application[],
  resumes: readonly Resume[],
  scope: DemandScope = 'all',
): TechDemandReport {
  const withText = resumes.filter((r) => r.text?.trim());
  const byName = new Map<string, TechDemand>();
  let jobs = 0;
  let withoutDescription = 0;

  for (const app of applications) {
    if (!inScope(app, scope)) continue;
    if (!app.jobDescription?.trim()) {
      withoutDescription++;
      continue;
    }
    const report = reportFor(app, withText);
    if (!report) continue;
    const items: MatchItem[] = [...report.exigidos, ...report.desejaveis];
    if (items.length === 0) continue;
    jobs++;
    for (const item of items) {
      const entry = byName.get(item.item) ?? {
        name: item.item,
        jobs: 0,
        required: 0,
        missing: 0,
        partial: 0,
        covered: 0,
        weight: 0,
      };
      entry.jobs++;
      if (item.grupo === 'exigido') entry.required++;
      if (item.nota === 0) entry.missing++;
      else if (item.nota === 0.5) entry.partial++;
      else entry.covered++;
      entry.weight += (item.grupo === 'exigido' ? 1 : 0.5) * (1 - item.nota);
      byName.set(item.item, entry);
    }
  }

  const all = [...byName.values()];
  const byWeight = (a: TechDemand, b: TechDemand) =>
    b.weight - a.weight ||
    b.jobs - a.jobs ||
    b.required - a.required ||
    a.name.localeCompare(b.name, 'pt-BR');
  // Coberto na maioria das vagas (ex.: só faltou no currículo escolhido para uma) é ponto forte.
  const gaps = all
    .filter((t) => t.missing + t.partial > 0 && t.missing + t.partial >= t.covered)
    .sort(byWeight);
  const strengths = all
    .filter((t) => t.covered > t.missing + t.partial)
    .sort(
      (a, b) => b.jobs - a.jobs || b.required - a.required || a.name.localeCompare(b.name, 'pt-BR'),
    );

  return { jobs, withoutDescription, hasResume: withText.length > 0, gaps, strengths };
}

/** "Falta" quando na maioria das vagas não aparece; senão "Parcial". */
export const demandStatus = (tech: TechDemand): 'falta' | 'parcial' =>
  tech.missing >= tech.partial ? 'falta' : 'parcial';
