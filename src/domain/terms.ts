import { normalizeSearch as fold } from './applications';
import { toLocalDate } from './dates';
import { termFieldsSchema } from './schemas';
import type { EntityPatch, NewEntity, Settings, Term, TermFields } from './types';

/** Áreas iniciais do glossário. A lista pode ser editada (fica nas configurações). */
export const DEFAULT_TERM_AREAS = [
  'Banco de dados',
  'Backend',
  'Linguagem',
  'Arquitetura',
  'Metodologia',
  'Segurança',
  'DevOps',
  'Front-end',
  'Geral',
] as const;

/** A lista de áreas salva, ou a inicial. */
export const termAreaList = (settings: Pick<Settings, 'termAreas'>): string[] =>
  settings.termAreas ?? [...DEFAULT_TERM_AREAS];

/**
 * Áreas para escolher e filtrar: as da lista e, depois, as que algum termo usa e saíram
 * da lista (nada some).
 */
export function areaOptions(list: readonly string[], terms: readonly Pick<Term, 'area'>[]) {
  const seen = new Set(list.map(fold));
  const extra = new Map<string, string>();
  for (const { area } of terms) {
    const name = area?.trim();
    if (name && !seen.has(fold(name)) && !extra.has(fold(name))) extra.set(fold(name), name);
  }
  return [...list, ...[...extra.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))];
}

/** A área como está na lista (mesma grafia), ou o texto digitado. */
export function matchArea(options: readonly string[], area: string | undefined) {
  const name = area?.trim();
  if (!name) return undefined;
  return options.find((option) => fold(option) === fold(name)) ?? name;
}

/** Termo novo, só com o nome: fica pendente até ser liberado para a revisão. */
export function newTerm(
  name: string,
  extra: Partial<Omit<TermFields, 'name'>> = {},
): NewEntity<Term> {
  return {
    relatedTermIds: [],
    topicIds: [],
    exerciseIds: [],
    links: [],
    ...extra,
    name: name.trim(),
    reviewStep: 0,
  };
}

export type TermState = 'pending' | 'review' | 'known';

export const TERM_STATE_LABELS: Record<TermState, string> = {
  pending: 'Pendente',
  review: 'Na revisão',
  known: 'Já sei',
};

export const termState = (term: Pick<Term, 'knownAt' | 'reviewDue'>): TermState =>
  term.knownAt ? 'known' : term.reviewDue ? 'review' : 'pending';

/** Termo na fila de revisões: tem data marcada e não está como "Já sei". */
export const inTermReview = (term: Pick<Term, 'reviewDue' | 'knownAt' | 'deletedAt'>) =>
  Boolean(term.reviewDue) && !term.knownAt && !term.deletedAt;

/** Termos com revisão vencida ou para hoje, os mais atrasados primeiro. */
export function dueTerms(terms: readonly Term[], today: string): Term[] {
  return terms
    .filter((t) => inTermReview(t) && t.reviewDue !== undefined && t.reviewDue <= today)
    .sort(
      (a, b) =>
        (a.reviewDue ?? '').localeCompare(b.reviewDue ?? '') ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

/** Dá para revisar: tem "O que é" escrito. */
export const hasMeaning = (term: Pick<Term, 'meaning'>) => Boolean(term.meaning?.trim());

/** Liberar para a revisão: entra na fila hoje, na primeira etapa. */
export function releasePatch(now: Date, manual: boolean): EntityPatch<Term> {
  return {
    reviewDue: toLocalDate(now),
    reviewStep: 0,
    releasedAt: now.toISOString(),
    releasedManually: manual || undefined,
    knownAt: undefined,
  };
}

/**
 * Termos que a liberação automática solta hoje, na ordem de cadastro, até `limit` por dia.
 * Só entram os pendentes que nunca foram liberados, que já têm "O que é" e que foram
 * cadastrados antes de hoje (o que você acabou de escrever não vira revisão no mesmo dia).
 * Os liberados pelo botão não contam no limite.
 */
export function termsToRelease(terms: readonly Term[], today: string, limit: number): Term[] {
  if (limit <= 0) return [];
  const live = terms.filter((t) => !t.deletedAt);
  const releasedToday = live.filter(
    (t) => t.releasedAt && !t.releasedManually && toLocalDate(new Date(t.releasedAt)) === today,
  ).length;
  const slots = limit - releasedToday;
  if (slots <= 0) return [];
  return live
    .filter(
      (t) =>
        termState(t) === 'pending' &&
        !t.releasedAt &&
        hasMeaning(t) &&
        toLocalDate(new Date(t.createdAt)) < today,
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, slots);
}

/** Termos relacionados, nos dois sentidos, em ordem alfabética. */
export function relatedTerms(term: Pick<Term, 'id' | 'relatedTermIds'>, terms: readonly Term[]) {
  const own = new Set(term.relatedTermIds);
  return terms
    .filter(
      (t) =>
        t.id !== term.id && !t.deletedAt && (own.has(t.id) || t.relatedTermIds.includes(term.id)),
    )
    .sort(byName);
}

/** Termos ligados a um tópico. */
export const topicTerms = (terms: readonly Term[], topicId: string) =>
  terms.filter((t) => !t.deletedAt && t.topicIds.includes(topicId)).sort(byName);

/** Termos ligados a um exercício. */
export const exerciseTerms = (terms: readonly Term[], exerciseId: string) =>
  terms.filter((t) => !t.deletedAt && t.exerciseIds.includes(exerciseId)).sort(byName);

export const byName = (a: Pick<Term, 'name'>, b: Pick<Term, 'name'>) =>
  a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });

/** Mesmo nome, sem diferença de maiúsculas e acentos. */
export const sameTermName = (a: string, b: string) => fold(a) === fold(b);

/**
 * Termo com o mesmo nome na mesma trilha (ou entre os gerais, sem trilha). O mesmo nome pode
 * existir em trilhas diferentes: "Interface" em Java e em TypeScript são termos diferentes.
 */
export const findTermByName = (terms: readonly Term[], name: string, trackId?: string) =>
  terms.find(
    (t) => !t.deletedAt && sameTermName(t.name, name) && (t.trackId ?? undefined) === trackId,
  );

/** Valor do filtro "Trilha" para os termos gerais (sem trilha). */
export const NO_TRACK = 'geral';

/** Termos que fazem sentido num lugar da trilha: os dela e os gerais. */
export const termsForTrack = (terms: readonly Term[], trackId: string | undefined) =>
  terms.filter((t) => !t.deletedAt && (!t.trackId || t.trackId === trackId));

/**
 * Ao excluir uma trilha, os termos dela não somem: viram gerais. Se já existe um geral com o
 * mesmo nome, o nome ganha a trilha entre parênteses, ex.: "Interface (Java)". Também tira as
 * ligações com os tópicos e exercícios que vão embora junto com a trilha.
 */
export function detachTrackTerms(
  terms: readonly Term[],
  track: { id: string; name: string },
  removed: { topicIds: readonly string[]; exerciseIds: readonly string[] },
): { id: string; patch: Pick<Term, 'trackId' | 'name' | 'topicIds' | 'exerciseIds'> }[] {
  const gone = new Set([...removed.topicIds, ...removed.exerciseIds]);
  const general = terms.filter((t) => !t.deletedAt && !t.trackId).map((t) => t.name);
  const changes: {
    id: string;
    patch: Pick<Term, 'trackId' | 'name' | 'topicIds' | 'exerciseIds'>;
  }[] = [];
  for (const term of terms) {
    if (term.deletedAt) continue;
    const topicIds = term.topicIds.filter((id) => !gone.has(id));
    const exerciseIds = term.exerciseIds.filter((id) => !gone.has(id));
    const own = term.trackId === track.id;
    if (
      !own &&
      topicIds.length === term.topicIds.length &&
      exerciseIds.length === term.exerciseIds.length
    ) {
      continue;
    }
    let name = term.name;
    if (own) {
      if (general.some((n) => sameTermName(n, name)))
        name = `${term.name} (${track.name})`.slice(0, 120);
      general.push(name);
    }
    changes.push({
      id: term.id,
      patch: { trackId: own ? undefined : term.trackId, name, topicIds, exerciseIds },
    });
  }
  return changes;
}

/** "Termo (SIGLA)". */
export const termLabel = (term: Pick<Term, 'name' | 'acronym'>) =>
  term.acronym ? `${term.name} (${term.acronym})` : term.name;

export type TermSort = 'name' | 'recent';

/** Busca por nome, sigla e textos; filtra por área e ordena. */
export function filterTerms(
  terms: readonly Term[],
  options: {
    query?: string;
    areas?: readonly string[];
    /** Ids de trilha; NO_TRACK para os gerais. */
    tracks?: readonly string[];
    sort?: TermSort;
  },
): Term[] {
  const needle = fold(options.query ?? '');
  const areas = new Set((options.areas ?? []).map(fold));
  const tracks = new Set(options.tracks ?? []);
  const found = terms.filter((t) => {
    if (t.deletedAt) return false;
    if (areas.size > 0 && !areas.has(fold(t.area ?? ''))) return false;
    if (tracks.size > 0 && !tracks.has(t.trackId ?? NO_TRACK)) return false;
    if (!needle) return true;
    return fold(
      [t.name, t.acronym, t.meaning, t.purpose, t.example, t.seenAt].filter(Boolean).join(' '),
    ).includes(needle);
  });
  return options.sort === 'recent'
    ? found.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : found.sort(byName);
}

/* ------------------------------------------------------------------ */
/* Importar uma lista de termos                                        */
/* ------------------------------------------------------------------ */

/** Campos que vêm de uma linha da lista colada. */
export type TermDraft = Pick<
  TermFields,
  'name' | 'acronym' | 'area' | 'meaning' | 'purpose' | 'example' | 'seenAt'
>;

export type TermImportStatus = 'new' | 'exists' | 'repeated' | 'invalid';

export interface TermImportRow {
  /** Linha do texto (ou posição na lista JSON), a partir de 1. */
  line: number;
  draft: TermDraft;
  status: TermImportStatus;
  /** Por que a linha não vai ser importada. */
  reason?: string;
}

export const TERM_IMPORT_LIMIT = 500;

type DraftKey = keyof TermDraft;

/** Nomes de coluna aceitos no JSON (sem acento, sem espaço, minúsculas). */
const JSON_KEYS: Record<string, DraftKey> = {
  termo: 'name',
  nome: 'name',
  name: 'name',
  term: 'name',
  titulo: 'name',
  sigla: 'acronym',
  acronym: 'acronym',
  area: 'area',
  categoria: 'area',
  category: 'area',
  oquee: 'meaning',
  significado: 'meaning',
  definicao: 'meaning',
  descricao: 'meaning',
  meaning: 'meaning',
  definition: 'meaning',
  paraqueserve: 'purpose',
  serve: 'purpose',
  uso: 'purpose',
  purpose: 'purpose',
  exemplo: 'example',
  example: 'example',
  codigo: 'example',
  code: 'example',
  ondeuseiouvi: 'seenAt',
  ondeusei: 'seenAt',
  ondevi: 'seenAt',
  seenat: 'seenAt',
};

const keyOf = (key: string) => JSON_KEYS[fold(key).replace(/[^a-z0-9]/g, '')];

/** `\n` escrito na linha vira quebra de linha. */
const unescape = (text: string) => text.replace(/\\n/g, '\n');

function clean(draft: Partial<Record<DraftKey, unknown>>): TermDraft {
  const out: Partial<Record<DraftKey, string>> = {};
  for (const [key, value] of Object.entries(draft) as [DraftKey, unknown][]) {
    if (typeof value === 'number') out[key] = String(value);
    else if (typeof value === 'string' && value.trim()) out[key] = value.trim();
  }
  return { ...out, name: out.name ?? '' };
}

function parseJsonList(json: unknown): Partial<Record<DraftKey, unknown>>[] | string {
  const list = Array.isArray(json)
    ? json
    : typeof json === 'object' && json !== null
      ? (Object.entries(json).find(
          ([key, value]) =>
            ['termos', 'terms', 'glossario', 'itens', 'items'].includes(fold(key)) &&
            Array.isArray(value),
        )?.[1] as unknown[] | undefined)
      : undefined;
  if (!list) return 'O JSON precisa ser uma lista de termos, ex.: [{"termo": "MVC"}].';
  return list.map((item) => {
    if (typeof item === 'string') return { name: item };
    if (typeof item !== 'object' || item === null) return {};
    const draft: Partial<Record<DraftKey, unknown>> = {};
    for (const [key, value] of Object.entries(item)) {
      const field = keyOf(key);
      if (field && draft[field] === undefined) draft[field] = value;
    }
    return draft;
  });
}

const FIELD_LABELS: Record<DraftKey, string> = {
  name: 'Termo',
  acronym: 'Sigla',
  area: 'Área',
  meaning: 'O que é',
  purpose: 'Para que serve',
  example: 'Exemplo',
  seenAt: 'Onde usei ou vi',
};

/** Uma linha "Termo | Área | O que é | Para que serve | Exemplo". */
function parseLine(line: string): Partial<Record<DraftKey, unknown>> {
  // "||" (ex.: a || b no código) não separa colunas; só a barra sozinha.
  const [name, area, meaning, purpose, ...rest] = line.split(/(?<!\|)\|(?!\|)/);
  // Com 6 colunas ou mais, a última é "Onde usei ou vi" e o exemplo fica com o meio,
  // que pode ter "|" dentro (ex.: cat log | grep erro).
  const seenAt = rest.length > 1 ? rest.pop() : undefined;
  return {
    name,
    area,
    meaning: meaning === undefined ? undefined : unescape(meaning),
    purpose: purpose === undefined ? undefined : unescape(purpose),
    example: rest.length > 0 ? unescape(rest.join('|')) : undefined,
    seenAt,
  };
}

/**
 * Lê a lista colada: JSON (lista de objetos ou de nomes) ou uma linha por termo no formato
 * "Termo | Área | O que é | Para que serve | Exemplo | Onde usei ou vi". Só o termo é
 * obrigatório.
 * Marca o que já existe (mesmo nome), o que se repete na lista e o que é inválido.
 */
export function parseTermList(
  text: string,
  existing: readonly Term[],
  areas: readonly string[] = [],
  /** Trilha onde os termos vão entrar (o "já existe" vale dentro dela). */
  trackId?: string,
): { ok: true; rows: TermImportRow[] } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: 'Cole a lista de termos.' };

  let entries: { line: number; draft: Partial<Record<DraftKey, unknown>> }[];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: 'O JSON não está válido. Confira vírgulas e aspas.' };
    }
    const list = parseJsonList(json);
    if (typeof list === 'string') return { ok: false, error: list };
    entries = list.map((draft, index) => ({ line: index + 1, draft }));
  } else {
    entries = text
      .split(/\r?\n/)
      .map((line, index) => ({ line: index + 1, text: line.trim() }))
      .filter(({ text: line }) => line && !line.startsWith('#'))
      .map(({ line, text: content }) => ({ line, draft: parseLine(content) }))
      // Cabeçalho "Termo | Área | …" copiado junto.
      .filter(({ draft }, index) => !(index === 0 && fold(String(draft.name ?? '')) === 'termo'));
  }
  if (entries.length === 0) return { ok: false, error: 'Nenhum termo encontrado no texto.' };
  if (entries.length > TERM_IMPORT_LIMIT) {
    return { ok: false, error: `São no máximo ${TERM_IMPORT_LIMIT} termos de uma vez.` };
  }

  const seen = new Set<string>();
  const rows = entries.map(({ line, draft: raw }): TermImportRow => {
    const draft = clean(raw);
    if (draft.area) draft.area = matchArea(areas, draft.area);
    if (!draft.name) return { line, draft, status: 'invalid', reason: 'Sem o nome do termo' };
    const check = termFieldsSchema
      .pick({
        name: true,
        acronym: true,
        area: true,
        meaning: true,
        purpose: true,
        example: true,
        seenAt: true,
      })
      .safeParse(draft);
    if (!check.success) {
      const issue = check.error.issues[0];
      const field = issue ? FIELD_LABELS[String(issue.path[0]) as DraftKey] : undefined;
      return {
        line,
        draft,
        status: 'invalid',
        reason: field ? `${field}: texto longo demais` : 'Linha inválida',
      };
    }
    const key = fold(draft.name);
    if (findTermByName(existing, draft.name, trackId)) return { line, draft, status: 'exists' };
    if (seen.has(key)) return { line, draft, status: 'repeated' };
    seen.add(key);
    return { line, draft, status: 'new' };
  });
  return { ok: true, rows };
}
