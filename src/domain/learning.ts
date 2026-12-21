import { addDaysToLocalDate } from './dates';
import { topicExercises } from './exercises';
import type { TopicStatus } from './enums';
import { REVIEW_STEPS } from './schemas';
import type { EntityPatch, Exercise, NewEntity, Task, Topic, Track } from './types';

/** Depois da última etapa, o tópico volta de tempos em tempos (manutenção). */
export const MAINTENANCE_DAYS = 60;

/**
 * Linguagem que você já sabe, para comparar. Opcional: numa tecnologia nova
 * (React, Angular…) pode não haver nada para comparar.
 */
export function compareLanguage(track: Pick<Track, 'compareWith'> | undefined): string | undefined {
  return track?.compareWith?.trim() || undefined;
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

type MasteryFields = Pick<
  Topic,
  'id' | 'explanation' | 'explainedAlone' | 'solvedAlone' | 'exercises' | 'exercise' | 'attempt'
>;

/** Exercícios da lista que usaram o tópico. */
const linkedTo = (topic: Pick<Topic, 'id'>, exercises: readonly Exercise[]) =>
  exercises.filter((e) => e.topicIds.includes(topic.id));

/**
 * Resolveu sem ajuda algum exercício que usou o tópico. `exercises` pode ser a lista
 * inteira: só contam os ligados ao tópico. Os campos antigos do tópico também contam.
 */
export function solvedAnyAlone(
  topic: Pick<Topic, 'id' | 'solvedAlone' | 'exercises'>,
  exercises: readonly Exercise[] = [],
): boolean {
  return (
    topic.solvedAlone ||
    (topic.exercises ?? []).some((e) => e.solvedAlone) ||
    linkedTo(topic, exercises).some((e) => e.solvedBy === 'alone')
  );
}

/** Quantos exercícios do tópico têm alguma solução escrita. */
export function exercisesAttempted(
  topic: Pick<Topic, 'id' | 'attempt' | 'exercises'>,
  exercises: readonly Exercise[] = [],
): number {
  const inner = (topic.exercises ?? []).filter((e) => e.attempt?.trim()).length;
  const linked = linkedTo(topic, exercises).filter((e) => e.solution?.trim()).length;
  return (topic.attempt?.trim() ? 1 : 0) + inner + linked;
}

/** O que ainda falta para poder marcar como "Dominado". Vazio = pode. */
export function masteryBlockers(
  topic: MasteryFields,
  exercises: readonly Exercise[] = [],
): string[] {
  const missing: string[] = [];
  if (!topic.explanation?.trim()) missing.push('Escrever a explicação com as suas palavras');
  if (!topic.explainedAlone) missing.push('Explicar sem olhar');
  if (!solvedAnyAlone(topic, exercises)) missing.push('Resolver um exercício sem ajuda');
  return missing;
}

export function canMaster(topic: MasteryFields, exercises: readonly Exercise[] = []): boolean {
  return masteryBlockers(topic, exercises).length === 0;
}

/**
 * Mudança de status. "Dominado" só vale se a regra estiver cumprida:
 * "li e entendi" fica como Estudando. Retorna `null` quando não é permitido.
 */
export function topicStatusPatch(
  topic: Topic,
  next: TopicStatus,
  now: Date,
  exercises: readonly Exercise[] = [],
): EntityPatch<Topic> | null {
  if (topic.status === next) return {};
  if (next === 'mastered') {
    if (!canMaster(topic, exercises)) return null;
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
  exercises: readonly Exercise[] = [],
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
  if (merged.status === 'mastered' && !canMaster(merged, exercises)) {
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
export function cycleSteps(topic: Topic, exercises: readonly Exercise[] = []): CycleStep[] {
  return [
    { key: 'guess', label: 'Palpite', done: Boolean(topic.guess?.trim()) },
    { key: 'exercise', label: 'Exercício', done: exercisesAttempted(topic, exercises) > 0 },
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
  const compare = compareLanguage(track);
  const lines = [`Estou estudando ${language}: ${topic.title}.`];
  if (compare) lines.push(`Já programo em ${compare}.`);
  if (topic.guess?.trim()) lines.push(`Meu palpite antes de estudar: "${topic.guess.trim()}".`);
  lines.push(
    '',
    'Me passe 1 exercício prático curto (uns 15 minutos) sobre esse tópico.',
    'NÃO mostre a solução: quero tentar sozinho primeiro.',
    EXERCISE_FORMAT,
  );
  if (compare) {
    lines.push(
      `Depois do enunciado, mostre só a ideia equivalente em ${compare}, para eu comparar com o que já sei.`,
    );
  }
  return lines.join('\n');
}

/**
 * Pedido para o Claude: mais um exercício, num cenário diferente dos que você já fez.
 */
export function nextExercisePrompt(
  track: Track | undefined,
  topic: Topic,
  exercises: readonly Exercise[] = [],
): string {
  const language = track?.name ?? 'programação';
  const compare = compareLanguage(track);
  const done = [
    ...topicExercises(topic),
    ...linkedTo(topic, exercises).map((e) => ({ title: e.title, statement: e.statement })),
  ]
    .filter((e) => e.title?.trim() || e.statement?.trim())
    .map((e) => {
      const summary = e.statement?.replace(/\s+/g, ' ').trim() ?? '';
      const title = e.title?.trim();
      const short = summary.length > 160 ? `${summary.slice(0, 157)}…` : summary;
      return title ? `${title}${short ? ` (${short})` : ''}` : short;
    });
  const lines = [`Estou estudando ${language}: ${topic.title}.`];
  if (compare) lines.push(`Já programo em ${compare}.`);
  if (done.length > 0) {
    lines.push('', 'Já fiz estes exercícios:');
    done.forEach((summary, i) => lines.push(`${i + 1}. ${summary}`));
  }
  lines.push(
    '',
    'Me passe 1 exercício novo sobre esse tópico, num cenário diferente dos anteriores',
    '(outro tipo de dado, um caso real de back-end ou um caso de borda). Uns 15 minutos.',
    'NÃO mostre a solução: quero tentar sozinho primeiro.',
    EXERCISE_FORMAT,
  );
  return lines.join('\n');
}

/** Formato pedido para o exercício: o app lê o título e o nível ao colar. */
const EXERCISE_FORMAT =
  'Comece com uma linha "Título: ..." e outra "Dificuldade: fácil, média ou difícil"; depois o enunciado com exemplos de entrada e saída.';

/** Pedido para o Claude: uma dica para destravar, sem a resposta. */
export function hintPrompt(
  track: Track | undefined,
  topic: Pick<Topic, 'title'>,
  exercise: { statement?: string; attempt?: string },
): string {
  const language = track?.name ?? 'programação';
  const lines = [
    `Estou estudando ${language}: ${topic.title}.`,
    '',
    'Exercício:',
    exercise.statement?.trim() || '(sem enunciado)',
  ];
  if (exercise.attempt?.trim()) {
    lines.push('', 'Até agora escrevi:', '```', exercise.attempt.trim(), '```');
  }
  lines.push(
    '',
    'Travei. Me dê só UMA dica pequena para eu continuar sozinho.',
    'NÃO mostre o código da solução nem a resposta.',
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

/** Pedido para o Claude: conferir a sua solução de um exercício (o primeiro, por padrão). */
export function solutionCheckPrompt(
  track: Track | undefined,
  topic: Pick<Topic, 'title' | 'exercise' | 'attempt'>,
  exercise: { statement?: string; attempt?: string } = {
    statement: topic.exercise,
    attempt: topic.attempt,
  },
): string {
  const language = track?.name ?? 'programação';
  return [
    `Estou estudando ${language}: ${topic.title}.`,
    '',
    'Exercício:',
    exercise.statement?.trim() || '(sem enunciado)',
    '',
    'Minha solução:',
    '```',
    exercise.attempt?.trim() ?? '',
    '```',
    '',
    'Diga se está correta e aponte os problemas, mas não me dê a solução pronta.',
    'Se houver erro, me dê uma dica para eu mesmo corrigir.',
  ].join('\n');
}

/**
 * Pedido para o Claude: um material de estudo completo sobre o tópico, sempre na
 * mesma estrutura, para salvar em PDF e guardar em Materiais.
 */
export function materialPrompt(track: Track | undefined, topic: Pick<Topic, 'title'>): string {
  const language = track?.name ?? 'programação';
  const compare = compareLanguage(track);
  const sections = [
    'O que é: em 2 ou 3 frases simples.',
    'Pra que serve: o problema que resolve e quando usar (e quando não usar).',
    'Como funciona: passo a passo, sem pular etapas.',
    'Exemplo mínimo: o menor código que funciona, comentado.',
    'Exemplo real: como aparece num projeto de verdade (ex.: uma API back-end).',
    ...(compare ? [`Comparando com ${compare}: o equivalente lado a lado e as diferenças.`] : []),
    'Erros comuns: os mais frequentes, por que acontecem e como evitar.',
    'Como cai em entrevista: o que costumam perguntar e o que esperam ouvir.',
    'Perguntas com respostas: 5 perguntas para eu me testar, com as respostas só no final.',
  ];
  return [
    `Estou estudando ${language}: ${topic.title}.`,
    ...(compare ? [`Já programo em ${compare}.`] : []),
    '',
    'Monte um material de estudo sobre esse tópico para eu salvar em PDF e reler depois.',
    'Escreva em português, direto, para quem está aprendendo. Use exatamente estas seções, com títulos:',
    '',
    ...sections.map((section, index) => `${index + 1}. ${section}`),
    '',
    'Formate em Markdown, com blocos de código. No fim, indique onde aprofundar na documentação oficial.',
  ].join('\n');
}

/** A tarefa de estudo do tópico que ainda não foi feita (a de data mais próxima). */
export function openStudyTask(topic: Pick<Topic, 'id'>, tasks: Task[]): Task | undefined {
  return tasks
    .filter((t) => t.topicId === topic.id && t.status !== 'done')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))[0];
}

export interface AgendaItem {
  date: string;
  kind: 'study' | 'review';
  topic: Topic;
  /** Tarefa de estudo, quando o item vem de Tarefas. */
  taskId?: string;
}

/**
 * Agenda de estudo: tarefas ligadas a tópicos e revisões programadas, do que está
 * atrasado até `days` dias à frente, por data.
 */
export function studyAgenda(topics: Topic[], tasks: Task[], today: string, days = 7): AgendaItem[] {
  const limit = addDaysToLocalDate(today, days);
  const byId = new Map(topics.map((t) => [t.id, t]));
  const items: AgendaItem[] = [];
  for (const task of tasks) {
    const topic = task.topicId ? byId.get(task.topicId) : undefined;
    if (!topic || task.status === 'done' || !task.dueDate || task.dueDate > limit) continue;
    items.push({ date: task.dueDate, kind: 'study', topic, taskId: task.id });
  }
  for (const topic of topics) {
    if (topic.reviewDue && topic.reviewDue <= limit) {
      items.push({ date: topic.reviewDue, kind: 'review', topic });
    }
  }
  return items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.topic.order - b.topic.order,
  );
}

export interface ReviewForecast {
  /** Revisões já vencidas (antes de hoje). */
  overdue: number;
  /** De hoje até `days - 1` dias à frente. */
  days: { date: string; count: number }[];
}

/** Quantas revisões vencem em cada dia: mostra os picos de carga antes de chegarem. */
export function reviewForecast(topics: Topic[], today: string, days = 30): ReviewForecast {
  const counts = new Map<string, number>();
  let overdue = 0;
  for (const topic of topics) {
    if (!topic.reviewDue) continue;
    if (topic.reviewDue < today) overdue += 1;
    else counts.set(topic.reviewDue, (counts.get(topic.reviewDue) ?? 0) + 1);
  }
  return {
    overdue,
    days: Array.from({ length: days }, (_, i) => {
      const date = addDaysToLocalDate(today, i);
      return { date, count: counts.get(date) ?? 0 };
    }),
  };
}
