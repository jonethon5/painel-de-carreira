import { z } from 'zod';
import { addDaysToLocalDate, toLocalDate } from './dates';
import { MAX_README_CHARS, githubUserSchema } from './schemas';
import type { GithubSnapshot } from './types';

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
  homepage: z.string().nullish(),
  fork: z.boolean().optional(),
  archived: z.boolean().optional(),
  private: z.boolean().optional(),
  pushed_at: z.string().nullish(),
  created_at: z.string().nullish(),
});

export type ApiRepo = z.infer<typeof apiRepoSchema>;

const apiCommitSchema = z.object({
  commit: z.object({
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
    fork: repo.fork ?? false,
    archived: repo.archived ?? false,
    pushedAt: isInstant(repo.pushed_at) ? new Date(repo.pushed_at).toISOString() : undefined,
    repoCreatedAt: isInstant(repo.created_at) ? new Date(repo.created_at).toISOString() : undefined,
    readme: previous?.readme,
    commitDays: previous?.commitDays ?? {},
    detailsFor: previous?.detailsFor,
    syncedAt: now.toISOString(),
  };
}

/** README e commits só são buscados de novo quando o repositório recebeu push. */
export function needsDetails(snapshot: GithubSnapshot): boolean {
  return snapshot.pushedAt !== undefined && snapshot.detailsFor !== snapshot.pushedAt;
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

    /** Datas dos commits do último ano (até 300, os mais recentes). */
    async commitDates(fullName: string, now: Date): Promise<string[]> {
      const since = new Date(now.getTime() - 366 * 86_400_000).toISOString();
      const path = `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}/commits`;
      const dates: string[] = [];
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
          const commit = apiCommitSchema.safeParse(item);
          const date = commit.success
            ? (commit.data.commit.author?.date ?? commit.data.commit.committer?.date)
            : undefined;
          if (date) dates.push(date);
        }
        if (body.length < 100) break;
      }
      return dates;
    },
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
