import type { Track } from './types';

export type StudySourceKind = 'youtube' | 'google' | 'docs' | 'documentary';

export interface StudySource {
  kind: StudySourceKind;
  label: string;
  /** O que exatamente vai ser buscado, para mostrar antes de abrir. */
  query: string;
  url: string;
}

interface OfficialDocs {
  match: RegExp;
  name: string;
  sites: string[];
}

/**
 * Documentação oficial das tecnologias mais comuns, pelo nome da trilha.
 * A ordem importa: "Spring" antes de "Java", "TypeScript" antes de "JavaScript".
 */
const OFFICIAL_DOCS: OfficialDocs[] = [
  { match: /\bspring\b/i, name: 'Spring', sites: ['docs.spring.io', 'spring.io/guides'] },
  { match: /\bkotlin\b/i, name: 'Kotlin', sites: ['kotlinlang.org/docs'] },
  { match: /\bjava\b(?!\s*script)/i, name: 'Java', sites: ['dev.java', 'docs.oracle.com'] },
  { match: /\btypescript\b|\bts\b/i, name: 'TypeScript', sites: ['typescriptlang.org/docs'] },
  { match: /\bnode/i, name: 'Node.js', sites: ['nodejs.org'] },
  { match: /\breact\b/i, name: 'React', sites: ['react.dev'] },
  { match: /\bangular\b/i, name: 'Angular', sites: ['angular.dev'] },
  { match: /\bvue\b/i, name: 'Vue', sites: ['vuejs.org'] },
  {
    match: /\bjavascript\b|\bjs\b|\bhtml\b|\bcss\b/i,
    name: 'MDN',
    sites: ['developer.mozilla.org'],
  },
  { match: /\bpostgre/i, name: 'PostgreSQL', sites: ['postgresql.org/docs'] },
  { match: /\bmysql\b/i, name: 'MySQL', sites: ['dev.mysql.com/doc'] },
  { match: /\bsql\b|banco de dados/i, name: 'PostgreSQL', sites: ['postgresql.org/docs'] },
  { match: /\bpython\b/i, name: 'Python', sites: ['docs.python.org'] },
  { match: /\bc#|\.net\b|\bdotnet\b/i, name: 'Microsoft Learn', sites: ['learn.microsoft.com'] },
  { match: /\bgit\b/i, name: 'Git', sites: ['git-scm.com/docs', 'git-scm.com/book'] },
  { match: /\bdocker\b/i, name: 'Docker', sites: ['docs.docker.com'] },
  { match: /\bkubernetes\b|\bk8s\b/i, name: 'Kubernetes', sites: ['kubernetes.io/docs'] },
  { match: /\blinux\b/i, name: 'man pages', sites: ['man7.org'] },
];

export function officialDocs(trackName: string): OfficialDocs | undefined {
  return OFFICIAL_DOCS.find((docs) => docs.match.test(trackName));
}

const youtube = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
const google = (query: string) => `https://www.google.com/search?q=${encodeURIComponent(query)}`;

/**
 * Onde procurar material sobre um tópico (ou sobre a trilha toda, sem tópico).
 * São só links de busca: nada é consultado até você clicar.
 */
export function studySources(
  track: Pick<Track, 'name'> | undefined,
  topicTitle?: string,
): StudySource[] {
  const trackName = track?.name.trim() ?? '';
  const subject = [trackName, topicTitle?.trim()].filter(Boolean).join(' ');
  if (!subject) return [];
  const videoQuery = topicTitle ? subject : `${trackName} curso completo`;
  const docs = trackName ? officialDocs(trackName) : undefined;
  const docsQuery = docs
    ? `${subject} ${docs.sites.map((site) => `site:${site}`).join(' OR ')}`
    : `${subject} documentação oficial`;
  const documentaryQuery = `${trackName || subject} documentário`;
  return [
    { kind: 'youtube', label: 'Vídeos no YouTube', query: videoQuery, url: youtube(videoQuery) },
    { kind: 'google', label: 'Artigos no Google', query: subject, url: google(subject) },
    {
      kind: 'docs',
      label: docs ? `Documentação oficial (${docs.name})` : 'Documentação oficial',
      query: docsQuery,
      url: google(docsQuery),
    },
    {
      kind: 'documentary',
      label: 'Documentários',
      query: documentaryQuery,
      url: youtube(documentaryQuery),
    },
  ];
}
