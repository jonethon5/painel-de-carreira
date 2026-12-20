import type { Assessment } from './types';

/** Média para passar direto quando você não informou outra. */
export const DEFAULT_PASSING_GRADE = 70;

/**
 * Entra na média normal: trabalhos e a chamada regular, com peso. 2ª chamada
 * substitui a regular, e exame e recuperação são outra etapa.
 */
export function countsForAverage(item: Assessment): boolean {
  if (!item.weight || item.weight <= 0) return false;
  return item.kind === 'assignment' || item.call === undefined || item.call === 'regular';
}

export type SimulationStatus =
  /** Nenhuma avaliação com peso cadastrado. */
  | 'no_weights'
  /** Já chega na média, mesmo tirando 0 no que falta. */
  | 'secured'
  /** Dá para chegar: `needed` é a média que falta nas restantes. */
  | 'reachable'
  /** Nem com 100 no que falta chega na média. */
  | 'impossible'
  /** Tudo com nota: passou. */
  | 'passed'
  /** Tudo com nota: ficou abaixo. */
  | 'failed';

export interface GradeSimulation {
  passing: number;
  /** Avaliações que entram na média, na ordem recebida. */
  counted: Assessment[];
  /** Soma dos pesos (o ideal é 100). */
  totalWeight: number;
  /** Peso do que ainda não tem nota nem simulação. */
  remainingWeight: number;
  /** Média com as notas e simulações que já existem, ou `null` sem nenhuma. */
  current: number | null;
  /** Média que falta tirar no restante para chegar em `passing`. */
  needed: number | null;
  /** Melhor média possível (100 em tudo que falta). */
  best: number | null;
  status: SimulationStatus;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * "Quanto preciso tirar para passar?". Regra: média ponderada pelos pesos maior ou
 * igual a `passing`. `simulated` guarda notas de teste para o que ainda não saiu.
 */
export function gradeSimulation(
  assessments: readonly Assessment[],
  passing: number,
  simulated: Readonly<Record<string, number>> = {},
): GradeSimulation {
  const counted = assessments.filter(countsForAverage);
  const totalWeight = counted.reduce((sum, a) => sum + (a.weight ?? 0), 0);
  let points = 0;
  let knownWeight = 0;
  for (const item of counted) {
    const grade = item.grade ?? simulated[item.id];
    if (grade === undefined) continue;
    points += grade * (item.weight ?? 0);
    knownWeight += item.weight ?? 0;
  }
  const remainingWeight = totalWeight - knownWeight;
  const base = { passing, counted, totalWeight, remainingWeight };
  if (totalWeight === 0) {
    return { ...base, current: null, needed: null, best: null, status: 'no_weights' };
  }
  const current = knownWeight > 0 ? round(points / knownWeight) : null;
  if (remainingWeight === 0) {
    const final = round(points / totalWeight);
    return {
      ...base,
      current: final,
      needed: null,
      best: final,
      status: final >= passing ? 'passed' : 'failed',
    };
  }
  const best = round((points + 100 * remainingWeight) / totalWeight);
  const needed = (passing * totalWeight - points) / remainingWeight;
  if (needed <= 0) return { ...base, current, needed: 0, best, status: 'secured' };
  if (needed > 100) return { ...base, current, needed: round(needed), best, status: 'impossible' };
  // Arredonda para cima: 69,95 não chega em 70.
  return { ...base, current, needed: Math.ceil(needed * 10) / 10, best, status: 'reachable' };
}
