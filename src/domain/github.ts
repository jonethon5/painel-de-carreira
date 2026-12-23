import { z } from 'zod';
import { addDaysToLocalDate, toLocalDate } from './dates';
import {
  MAX_README_CHARS,
  MAX_RECENT_COMMITS,
  MAX_REPO_LANGUAGES,
  githubUserSchema,
} from './schemas';
import type { GithubCommit, GithubSnapshot } from './types';

/**
 * Leitura da API pública do GitHub (sem chave, só repositórios públicos).
 * É a única chamada para fora do aparelho, e só leva o nome de usuário ou do repositório.
 */
export const GITHUB_API = 'https://api.github.com';

/** Aceita "fulano", "@fulano" ou "https://github.com/fulano". */
export function parseGithubUser(input: string): string | undefined {
  const text = input
    .trim()
    .replace(/^@/, '')
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
    .replace(/\/.*$/, '');
  const result = githubUserSchema.safeParse(text);
  return result.success ? result.data : undefined;
}

export interface RepoRef {
  owner: string;
  repo: string;
}

/** "https://github.com/dono/repo(.git)" ou "dono/repo". */
export function parseRepoRef(input: string | undefined): RepoRef | undefined {
  if (!input) return undefined;
  const match =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i.exec(input.trim()) ??
    /^([^/\s]+)\/([^/\s#?]+)$/.exec(input.trim());
  if (!match?.[1] || !match[2]) return undefined;
  const owner = parseGithubUser(match[1]);
  const repo = match[2].replace(/\.git$/i, '');
  if (!owner || !/^[\w.-]{1,100}$/.test(repo)) return undefined;
  return { owner, repo };
}

/** Nome completo em minúsculas, para comparar ("Dono/Repo" e "dono/repo" são o mesmo). */
export const repoKey = (fullName: string) => fullName.toLowerCase();

/** Campos usados de um repositório, como a API devolve. O resto é ignorado. */
const apiRepoSchema = z.object({
  id: z.number().int().positive(),
  full_name: z.string().min(3).max(200),
  html_url: z.url(),
  description: z.string().nullish(),
  language: z.string().nullish(),
  topics: z.array(z.string()).optional(),
  stargazers_count: z.number().int().min(0).optional(),
  forks_count: z.number().int().min(0).optional(),
  license: z.object({ spdx_id: z.string().nullish(), name: z.string().nullish() }).nullish(),
  homepage: z.string().nullish(),
  fork: z.boolean().optional(),
  archived: z.boolean().optional(),
  private: z.boolean().optional(),
  pushed_at: z.string().nullish(),
  created_at: z.string().nullish(),
});

export type ApiRepo = z.infer<typeof apiRepoSchema>;

const apiCommitSchema = z.object({
  sha: z.string(),
  commit: z.object({
    message: z.string().optional(),
    author: z.object({ date: z.string() }).nullish(),
    committer: z.object({ date: z.string() }).nullish(),
  }),
});

const isInstant = (value: string | null | undefined): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

const clip = (text: string | null | undefined, max: number) => {
  const value = text?.trim();
  return value ? value.slice(0, max) : undefined;
};

/** Repositório da API → dados guardados no projeto (sem README e commits, que vêm à parte). */
export function snapshotFromRepo(
  repo: ApiRepo,
  now: Date,
  previous?: GithubSnapshot,
): GithubSnapshot {
  const homepage = clip(repo.homepage, 2000);
  return {
    repoId: repo.id,
    fullName: repo.full_name,
    url: repo.html_url.startsWith('https://')
      ? repo.html_url
      : `https://github.com/${repo.full_name}`,
    description: clip(repo.description, 1000),
    language: clip(repo.language, 60),
    topics: (repo.topics ?? []).map((t) => t.slice(0, 60)).slice(0, 30),
    stars: repo.stargazers_count ?? 0,
    homepage: homepage && /^https?:\/\//i.test(homepage) ? homepage : undefined,
    forks: repo.forks_count ?? 0,
    license: licenseOf(repo),
    fork: repo.fork ?? false,
    archived: repo.archived ?? false,
    pushedAt: isInstant(repo.pushed_at) ? new Date(repo.pushed_at).toISOString() : undefined,
    repoCreatedAt: isInstant(repo.created_at) ? new Date(repo.created_at).toISOString() : undefined,
    readme: previous?.readme,
    commitDays: previous?.commitDays ?? {},
    detailsFor: previous?.detailsFor,
    detailsVersion: previous?.detailsVersion,
    languages: previous?.languages,
    recentCommits: previous?.recentCommits,
    syncedAt: now.toISOString(),
  };
}

/** "MIT", "Apache-2.0"... Sem licença reconhecida, nada. */
function licenseOf(repo: ApiRepo): string | undefined {
  const id = repo.license?.spdx_id?.trim();
  if (id && id !== 'NOASSERTION') return id.slice(0, 60);
  return clip(repo.license?.name, 60);
}

/**
 * Versão do que é guardado de cada repositório além da lista: 1 = README e commits por dia;
 * 2 = também linguagens e mensagens dos últimos commits.
 */
export const DETAILS_VERSION = 2;

/**
 * README, commits e linguagens só são buscados de novo quando o repositório recebeu push
 * (ou quando o painel passou a guardar algo que ainda falta).
 */
export function needsDetails(snapshot: GithubSnapshot): boolean {
  return (
    snapshot.pushedAt !== undefined &&
    (snapshot.detailsFor !== snapshot.pushedAt || (snapshot.detailsVersion ?? 1) < DETAILS_VERSION)
  );
}

/** O README só muda com push; quando só falta o que é novo no painel, não precisa buscar. */
export const needsReadme = (snapshot: GithubSnapshot) =>
  snapshot.detailsFor === undefined || snapshot.detailsFor !== snapshot.pushedAt;

export interface ApiCommit {
  sha: string;
  /** Primeira linha da mensagem. */
  message: string;
  date: string;
}

/** Os commits mais recentes que valem guardar (mensagem e data válidas). */
export function recentCommitsFrom(commits: readonly ApiCommit[]): GithubCommit[] {
  return [...commits]
    .filter((c) => /^[0-9a-f]{7,40}$/i.test(c.sha) && c.message && isInstant(c.date))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, MAX_RECENT_COMMITS)
    .map((c) => ({ sha: c.sha, message: c.message, date: new Date(c.date).toISOString() }));
}

/** As linguagens com mais código (o GitHub manda em bytes). */
export function languagesFrom(body: unknown): Record<string, number> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const entries = Object.entries(body as Record<string, unknown>).flatMap(([name, bytes]) =>
    typeof bytes === 'number' && Number.isInteger(bytes) && bytes > 0 && name.trim()
      ? [[name.trim().slice(0, 60), bytes] as const]
      : [],
  );
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, MAX_REPO_LANGUAGES));
}

/** Commits por dia (data local), só os do último ano. */
export function commitDaysFrom(dates: string[], today: string): Record<string, number> {
  const since = addDaysToLocalDate(today, -365);
  const days: Record<string, number> = {};
  for (const date of dates) {
    if (!isInstant(date)) continue;
    const day = toLocalDate(new Date(date));
    if (day < since || day > today) continue;
    days[day] = (days[day] ?? 0) + 1;
  }
  return days;
}

/**
 * README para mostrar sem buscar nada de fora: tira imagens, selos (badges), comentários e
 * HTML; links viram só o texto. O que sobra é o markdown simples que o painel já mostra.
 */
export function cleanReadme(source: string): string {
  return source
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, '$1')
    .replace(/^\[[^\]]+\]:\s*\S+.*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_README_CHARS);
}

export type GithubErrorKind = 'not-found' | 'rate-limit' | 'offline' | 'invalid';

export class GithubError extends Error {
  constructor(
    readonly kind: GithubErrorKind,
    message: string,
    /** Quando o limite de consultas volta (só em `rate-limit`). */
    readonly resetAt?: Date,
  ) {
    super(message);
    this.name = 'GithubError';
  }
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface GithubClientOptions {
  fetch?: FetchLike;
  /** Chamado com quantas consultas ainda restam nesta hora. */
  onRemaining?: (remaining: number) => void;
}

/** Erro amigável em português para mostrar na tela. */
export function githubErrorMessage(error: unknown): string {
  if (error instanceof GithubError) {
    if (error.kind === 'rate-limit') {
      const at = error.resetAt
        ? ` Volta às ${error.resetAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`
        : '';
      return `O GitHub limita as consultas sem login a 60 por hora e elas acabaram.${at}`;
    }
    return error.message;
  }
  return 'Não foi possível falar com o GitHub.';
}

/** Cliente mínimo da API pública do GitHub. */
export function createGithubClient(options: GithubClientOptions = {}) {
  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));

  async function request(path: string, accept = 'application/vnd.github+json') {
    let response: Response;
    try {
      response = await doFetch(`${GITHUB_API}${path}`, {
        headers: { Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      throw new GithubError('offline', 'Sem conexão com o GitHub. Confira a internet.');
    }
    const remaining = Number(response.headers.get('x-ratelimit-remaining'));
    if (response.headers.has('x-ratelimit-remaining') && Number.isFinite(remaining)) {
      options.onRemaining?.(remaining);
    }
    if (
      response.status === 429 ||
      (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
    ) {
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      throw new GithubError(
        'rate-limit',
        'Limite de consultas do GitHub atingido.',
        Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000) : undefined,
      );
    }
    return response;
  }

  async function json(path: string): Promise<unknown> {
    const response = await request(path);
    if (response.status === 404) {
      throw new GithubError('not-found', 'Não encontrei no GitHub.');
    }
    if (!response.ok) {
      throw new GithubError('invalid', `O GitHub respondeu com erro (${response.status}).`);
    }
    return response.json();
  }

  return {
    /** Repositórios públicos do usuário, do push mais recente ao mais antigo (até 100). */
    async listRepos(user: string): Promise<ApiRepo[]> {
      let body: unknown;
      try {
        body = await json(
          `/users/${encodeURIComponent(user)}/repos?per_page=100&sort=pushed&type=owner`,
        );
      } catch (error) {
        if (error instanceof GithubError && error.kind === 'not-found') {
          throw new GithubError('not-found', `Não encontrei o usuário "${user}" no GitHub.`);
        }
        throw error;
      }
      if (!Array.isArray(body)) throw new GithubError('invalid', 'Resposta inesperada do GitHub.');
      return body.flatMap((item) => {
        const repo = apiRepoSchema.safeParse(item);
        return repo.success && !repo.data.private ? [repo.data] : [];
      });
    },

    /** Um repositório público qualquer, pelo dono e nome. */
    async getRepo({ owner, repo }: RepoRef): Promise<ApiRepo> {
      let body: unknown;
      try {
        body = await json(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
      } catch (error) {
        if (error instanceof GithubError && error.kind === 'not-found') {
          throw new GithubError(
            'not-found',
            `Não encontrei o repositório ${owner}/${repo}. Ele é público?`,
          );
        }
        throw error;
      }
      const parsed = apiRepoSchema.safeParse(body);
      if (!parsed.success) throw new GithubError('invalid', 'Resposta inesperada do GitHub.');
      return parsed.data;
    },

    /** Texto do README; sem README, `undefined`. */
    async readme(fullName: string): Promise<string | undefined> {
      const response = await request(
        `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}/readme`,
        'application/vnd.github.raw+json',
      );
      if (response.status === 404) return undefined;
      if (!response.ok) {
        throw new GithubError('invalid', `O GitHub respondeu com erro (${response.status}).`);
      }
      return (await response.text()).slice(0, MAX_README_CHARS * 2);
    },

    /** Bytes de código por linguagem; repositório vazio ou sumido, nada. */
    async languages(fullName: string): Promise<Record<string, number>> {
      const response = await request(
        `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}/languages`,
      );
      if (response.status === 404 || response.status === 409) return {};
      if (!response.ok) {
        throw new GithubError('invalid', `O GitHub respondeu com erro (${response.status}).`);
      }
      return languagesFrom(await response.json());
    },

    /** Commits do último ano (até 300, os mais recentes), com data e primeira linha. */
    async commits(fullName: string, now: Date): Promise<ApiCommit[]> {
      const since = new Date(now.getTime() - 366 * 86_400_000).toISOString();
      const path = `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}/commits`;
      const commits: ApiCommit[] = [];
      for (let page = 1; page <= 3; page++) {
        const response = await request(
          `${path}?since=${encodeURIComponent(since)}&per_page=100&page=${page}`,
        );
        // 409: repositório vazio; 404: sumiu ou ficou privado.
        if (response.status === 409 || response.status === 404) break;
        if (!response.ok) {
          throw new GithubError('invalid', `O GitHub respondeu com erro (${response.status}).`);
        }
        const body: unknown = await response.json();
        if (!Array.isArray(body)) break;
        for (const item of body) {
          const parsed = apiCommitSchema.safeParse(item);
          if (!parsed.success) continue;
          const { sha, commit } = parsed.data;
          const date = commit.author?.date ?? commit.committer?.date;
          if (!date) continue;
          const message = (commit.message ?? '').split('\n')[0]?.trim().slice(0, 200) ?? '';
          commits.push({ sha, message, date });
        }
        if (body.length < 100) break;
      }
      return commits;
    },
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
