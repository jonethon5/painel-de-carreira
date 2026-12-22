import type { LinkKind } from './enums';
import type { BackupData, StudyLink, Topic } from './types';

/** Nome da fonte criada a partir da antiga "Resposta do Claude". */
export const CLAUDE_REFERENCE_LABEL = 'Resposta do Claude';

/** Id fixo: rodar a migração de novo (ou importar o mesmo backup) não duplica a fonte. */
export const referenceSourceId = (topicId: string) => `claude-${topicId}`;

/**
 * Tópico antigo: a "Resposta do Claude" sai do campo próprio e vira uma fonte do tipo Claude
 * em "Onde estudei", com o texto colado. Nada se perde; a data de alteração não muda, para
 * uma mesclagem com outro backup não achar que é uma edição nova.
 * Devolve o mesmo objeto quando não há o que migrar.
 */
export function migrateTopicReference<T extends Pick<Topic, 'id' | 'reference' | 'links'>>(
  topic: T,
): T {
  const text = topic.reference?.trim();
  if (topic.reference === undefined) return topic;
  const { reference: _old, ...rest } = topic;
  if (!text) return rest as T;
  const id = referenceSourceId(topic.id);
  const links: StudyLink[] = topic.links.some((link) => link.id === id)
    ? topic.links
    : [{ id, kind: 'claude', label: CLAUDE_REFERENCE_LABEL, text }, ...topic.links];
  return { ...rest, links } as T;
}

/** A mesma migração num backup inteiro. */
export function migrateBackupTopicSources(data: BackupData): BackupData {
  if (!data.topics.some((t) => t.reference !== undefined)) return data;
  return { ...data, topics: data.topics.map(migrateTopicReference) };
}

const HOSTS: [RegExp, LinkKind][] = [
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, 'youtube'],
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, 'chatgpt'],
  [/(^|\.)gemini\.google\.com$|(^|\.)g\.co$/, 'gemini'],
  [/(^|\.)claude\.ai$/, 'claude'],
];

/** Tipo da fonte pelo endereço (YouTube, ChatGPT, Gemini, Claude), para adicionar rápido. */
export function sourceKindFromUrl(url: string): LinkKind | undefined {
  let host: string;
  try {
    host = new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  return HOSTS.find(([pattern]) => pattern.test(host))?.[1];
}

/** Move a fonte uma posição para cima (-1) ou para baixo (+1). */
export function moveSource<T extends { id: string }>(
  list: readonly T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const from = list.findIndex((item) => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to] as T, next[from] as T];
  return next;
}
