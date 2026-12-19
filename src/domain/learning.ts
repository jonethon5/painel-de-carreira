import { addDaysToLocalDate } from './dates';
import type { TopicStatus } from './enums';
import { REVIEW_STEPS } from './schemas';
import type { EntityPatch, NewEntity, Topic, Track } from './types';

/** Depois da última etapa, o tópico volta de tempos em tempos (manutenção). */
export const MAINTENANCE_DAYS = 60;

/** Linguagem de comparação quando a trilha não define outra. */
export const DEFAULT_COMPARE_WITH = 'JavaScript / Node';

export function compareLanguage(track: Pick<Track, 'compareWith'> | undefined): string {
  return track?.compareWith?.trim() || DEFAULT_COMPARE_WITH;
}

/** Tópico novo, vazio, no fim da trilha. */
export function newTopic(trackId: string, title: string, order: number): NewEntity<Topic> {
  return {
    trackId,
    title: title.trim(),
    order,
    status: 'not_started',
    solvedAlone: false,
    explainedAlone: false,
    links: [],
    questions: [],
    reviewStep: 0,
  };
}

/** Próxima posição numa lista ordenada. */
export function nextOrder(items: readonly { order: number }[]): number {
  return items.reduce((max, item) => Math.max(max, item.order + 1), 0);
}

/** O que ainda falta para poder marcar como "Dominado". Vazio = pode. */
export function masteryBlockers(
  topic: Pick<Topic, 'explanation' | 'explainedAlone' | 'solvedAlone'>,
): string[] {
  const missing: string[] = [];
  if (!topic.explanation?.trim()) missing.push('Escrever a explicação com as suas palavras');
  if (!topic.explainedAlone) missing.push('Explicar sem olhar');
  if (!topic.solvedAlone) missing.push('Resolver um exercício sem ajuda');
  return missing;
}

export function canMaster(
  topic: Pick<Topic, 'explanation' | 'explainedAlone' | 'solvedAlone'>,
): boolean {
  return masteryBlockers(topic).length === 0;
}

/**
 * Mudança de status. "Dominado" só vale se a regra estiver cumprida:
 * "li e entendi" fica como Estudando. Retorna `null` quando não é permitido.
 */
export function topicStatusPatch(
  topic: Topic,
  next: TopicStatus,
  now: Date,
): EntityPatch<Topic> | null {
  if (topic.status === next) return {};
  if (next === 'mastered') {
    if (!canMaster(topic)) return null;
    return { status: next, masteredAt: now.toISOString() };
  }
  return { status: next, masteredAt: undefined };
}

/**
 * Ao editar campos de um tópico:
 * - escrever qualquer coisa tira do "Não iniciado";
 * - a primeira explicação agenda as revisões (1, 3, 7 e 21 dias);
 * - se a regra do "Dominado" deixar de valer, o tópico volta para Praticando.
 */
export function topicEditPatch(
  topic: Topic,
  changes: EntityPatch<Topic>,
  today: string,
): EntityPatch<Topic> {
  const merged = { ...topic, ...changes };
  const patch: EntityPatch<Topic> = { ...changes };
  const wroteSomething = Object.entries(changes).some(
    ([, value]) =>
      (typeof value === 'string' && value.trim() !== '') ||
      value === true ||
      (Array.isArray(value) && value.length > 0),
  );
  if (merged.status === 'not_started' && wroteSomething) patch.status = 'studying';
  if (!merged.reviewDue && merged.explanation?.trim()) {
    patch.reviewStep = 0;
    patch.reviewDue = addDaysToLocalDate(today, REVIEW_STEPS[0]);
  }
  if (merged.status === 'mastered' && !canMaster(merged)) {
    patch.status = 'practicing';
    patch.masteredAt = undefined;
  }
  return patch;
}

/**
 * Resultado de uma revisão. Lembrou: avança uma etapa (1 → 3 → 7 → 21 dias, depois
 * manutenção). Não lembrou: volta ao início e, se estava Dominado, volta para Praticando.
 */
export function reviewOutcome(
  topic: Topic,
  remembered: boolean,
  today: string,
  now: Date,
): EntityPatch<Topic> {
  const lastReviewedAt = now.toISOString();
  if (!remembered) {
    return {
      reviewStep: 0,
      reviewDue: addDaysToLocalDate(today, REVIEW_STEPS[0]),
      lastReviewedAt,
      ...(topic.status === 'mastered' ? { status: 'practicing', masteredAt: undefined } : {}),
    };
  }
  const step = Math.min(topic.reviewStep + 1, REVIEW_STEPS.length);
  return {
    reviewStep: step,
    reviewDue: addDaysToLocalDate(today, REVIEW_STEPS[step] ?? MAINTENANCE_DAYS),
    lastReviewedAt,
  };
}

/** Rótulo da etapa atual da revisão, ex.: "Etapa 2 de 4 (3 dias)". */
export function reviewStepLabel(step: number): string {
  const days = REVIEW_STEPS[step];
  return days === undefined
    ? `Manutenção (a cada ${MAINTENANCE_DAYS} dias)`
    : `Etapa ${step + 1} de ${REVIEW_STEPS.length} (${days} ${days === 1 ? 'dia' : 'dias'})`;
}

/** Tópicos com revisão vencida ou para hoje, os mais atrasados primeiro. */
export function dueTopics(topics: Topic[], today: string): Topic[] {
  return topics
    .filter((t) => t.reviewDue !== undefined && t.reviewDue <= today)
    .sort((a, b) => (a.reviewDue ?? '').localeCompare(b.reviewDue ?? '') || a.order - b.order);
}

export interface TrackProgress {
  total: number;
  byStatus: Record<TopicStatus, number>;
  /** Porcentagem de tópicos dominados (0–100). */
  percent: number;
  due: number;
}

export function trackProgress(topics: Topic[], today: string): TrackProgress {
  const byStatus: Record<TopicStatus, number> = {
    not_started: 0,
    studying: 0,
    practicing: 0,
    mastered: 0,
  };
  for (const topic of topics) byStatus[topic.status] += 1;
  const total = topics.length;
  return {
    total,
    byStatus,
    percent: total === 0 ? 0 : Math.round((byStatus.mastered / total) * 100),
    due: dueTopics(topics, today).length,
  };
}

export type CycleStepKey = 'guess' | 'exercise' | 'explanation' | 'review';

export interface CycleStep {
  key: CycleStepKey;
  label: string;
  done: boolean;
}

/** As etapas do ciclo de estudo, na ordem, e quais já foram feitas. */
export function cycleSteps(topic: Topic): CycleStep[] {
  return [
    { key: 'guess', label: 'Palpite', done: Boolean(topic.guess?.trim()) },
    { key: 'exercise', label: 'Exercício', done: Boolean(topic.attempt?.trim()) },
    {
      key: 'explanation',
      label: 'Explicação',
      done: Boolean(topic.explanation?.trim()) && topic.explainedAlone,
    },
    { key: 'review', label: 'Revisões', done: topic.reviewStep >= REVIEW_STEPS.length },
  ];
}

/** Pedido para o Claude: um exercício curto, sem a resposta. */
export function exercisePrompt(track: Track | undefined, topic: Topic): string {
  const language = track?.name ?? 'programação';
  const lines = [
    `Estou estudando ${language}: ${topic.title}.`,
    `Já programo em ${compareLanguage(track)}.`,
  ];
  if (topic.guess?.trim()) lines.push(`Meu palpite antes de estudar: "${topic.guess.trim()}".`);
  lines.push(
    '',
    'Me passe 1 exercício prático curto (uns 15 minutos) sobre esse tópico.',
    'NÃO mostre a solução: quero tentar sozinho primeiro.',
    `Depois do enunciado, mostre só a ideia equivalente em ${compareLanguage(track)}, para eu comparar com o que já sei.`,
  );
  return lines.join('\n');
}

/** Pedido para o Claude: corrigir a sua explicação, sem reescrever por você. */
export function explanationCheckPrompt(track: Track | undefined, topic: Topic): string {
  const language = track?.name ?? 'programação';
  return [
    `Estou estudando ${language}: ${topic.title}.`,
    'Expliquei com as minhas palavras, sem consultar nada:',
    '',
    `"${topic.explanation?.trim() ?? ''}"`,
    '',
    'Aponte o que está errado ou faltando, em tópicos curtos. Não reescreva a explicação por mim.',
    'Depois me faça 3 perguntas de entrevista sobre esse tópico, sem as respostas.',
  ].join('\n');
}

/** Pedido para o Claude: conferir a sua solução do exercício. */
export function solutionCheckPrompt(track: Track | undefined, topic: Topic): string {
  const language = track?.name ?? 'programação';
  return [
    `Estou estudando ${language}: ${topic.title}.`,
    '',
    'Exercício:',
    topic.exercise?.trim() || '(sem enunciado)',
    '',
    'Minha solução:',
    '```',
    topic.attempt?.trim() ?? '',
    '```',
    '',
    'Diga se está correta e aponte os problemas, mas não me dê a solução pronta.',
    'Se houver erro, me dê uma dica para eu mesmo corrigir.',
  ].join('\n');
}
