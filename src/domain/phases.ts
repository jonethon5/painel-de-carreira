import type { PhaseStatus } from './enums';
import type { Application, ApplicationPhase } from './types';

/**
 * Fases do processo seletivo de uma candidatura: uma trilha em ordem
 * (Candidatura enviada → Triagem → Teste técnico → Entrevista → Proposta…).
 */

/** Nomes sugeridos; dá para digitar qualquer outro. */
export const PHASE_SUGGESTIONS = [
  'Candidatura enviada',
  'Triagem do RH',
  'Teste de lógica',
  'Teste técnico',
  'Fit Cultural',
  'Redação',
  'Dinâmica em grupo',
  'Entrevista com RH',
  'Entrevista técnica',
  'Entrevista com gestor',
  'Proposta',
  'Outra',
] as const;

/** Fase vencida: conta como andamento concluído. */
const PASSED: PhaseStatus[] = ['done', 'approved'];
/** Fase que não vai mais acontecer nem precisa de ação. */
const FINISHED: PhaseStatus[] = ['done', 'approved', 'rejected'];

export const isPhasePassed = (phase: Pick<ApplicationPhase, 'status'>) =>
  PASSED.includes(phase.status);
export const isPhaseFinished = (phase: Pick<ApplicationPhase, 'status'>) =>
  FINISHED.includes(phase.status);

export function newPhase(name = '', id: string = crypto.randomUUID()): ApplicationPhase {
  return { id, name, status: 'pending' };
}

export interface CurrentPhase {
  /** Posição a partir de 1; igual a `total` + 1 quando todas foram vencidas. */
  position: number;
  total: number;
  phase: ApplicationPhase | undefined;
  /** Fases feitas ou aprovadas. */
  passed: number;
  /** Todas feitas ou aprovadas. */
  complete: boolean;
}

/** Fase atual: a primeira que não está Feita nem Aprovada. */
export function currentPhase(phases: readonly ApplicationPhase[]): CurrentPhase | null {
  if (phases.length === 0) return null;
  const index = phases.findIndex((p) => !isPhasePassed(p));
  const passed = phases.filter(isPhasePassed).length;
  return {
    position: index === -1 ? phases.length + 1 : index + 1,
    total: phases.length,
    phase: index === -1 ? undefined : phases[index],
    passed,
    complete: index === -1,
  };
}

/** "Fase atual: 2 de 4" ou "Todas as 4 fases concluídas". */
export function currentPhaseLabel(phases: readonly ApplicationPhase[]): string | null {
  const current = currentPhase(phases);
  if (!current) return null;
  if (current.complete) {
    return current.total === 1 ? 'Fase concluída' : `Todas as ${current.total} fases concluídas`;
  }
  return `Fase atual: ${current.position} de ${current.total}`;
}

/** Move a fase uma posição para cima (-1) ou para baixo (+1). */
export function movePhase<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(target, 0, item);
  return next;
}

/** Leva a fase de uma posição para outra (arrastar e soltar). */
export function reorderPhase<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

export function removeById<T extends { id: string }>(list: readonly T[], id: string): T[] {
  return list.filter((item) => item.id !== id);
}

export function updateById<T extends { id: string }>(
  list: readonly T[],
  id: string,
  patch: Partial<T>,
): T[] {
  return list.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

/** A fase acabou de ser marcada como Reprovada: vale perguntar se encerra a candidatura. */
export function becameRejected(before: PhaseStatus, after: PhaseStatus): boolean {
  return after === 'rejected' && before !== 'rejected';
}

/** Todas vencidas e a última é a Proposta: esperar a sua decisão em Teste/Entrevista. */
export function waitingOnOffer(phases: readonly ApplicationPhase[]): boolean {
  const last = phases.at(-1);
  return (
    phases.length > 0 &&
    phases.every(isPhasePassed) &&
    last !== undefined &&
    /^proposta\b/i.test(last.name.trim())
  );
}

/** Uma data de fase que vai para o Calendário e para "Seus prazos". */
export interface PhaseDate {
  /** Id único do item: candidatura, fase e tipo de data. */
  key: string;
  applicationId: string;
  phaseId: string;
  title: string;
  date: string;
  time?: string;
  /** "agenda": data marcada; "prazo": prazo para fazer. */
  type: 'agenda' | 'prazo';
  /** A fase já terminou ou a candidatura foi encerrada. */
  done: boolean;
}

export function phaseDates(app: Application): PhaseDate[] {
  const out: PhaseDate[] = [];
  for (const phase of app.phases ?? []) {
    const done = app.status === 'closed' || isPhaseFinished(phase);
    const base = { applicationId: app.id, phaseId: phase.id, done };
    if (phase.date) {
      out.push({
        ...base,
        key: `${app.id}:${phase.id}:agenda`,
        title: `${app.company}: ${phase.name}`,
        date: phase.date,
        time: phase.time,
        type: 'agenda',
      });
    }
    if (phase.deadlineDate) {
      out.push({
        ...base,
        key: `${app.id}:${phase.id}:prazo`,
        title: `${app.company}: ${phase.name} (prazo)`,
        date: phase.deadlineDate,
        time: phase.deadlineTime,
        type: 'prazo',
      });
    }
  }
  return out;
}
