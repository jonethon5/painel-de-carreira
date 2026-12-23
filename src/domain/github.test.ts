import { describe, expect, it, vi } from 'vitest';
import {
  DETAILS_VERSION,
  GithubError,
  cleanReadme,
  commitDaysFrom,
  createGithubClient,
  githubErrorMessage,
  languagesFrom,
  needsDetails,
  needsReadme,
  parseGithubUser,
  parseRepoRef,
  recentCommitsFrom,
  snapshotFromRepo,
} from './github';
import { makeApiRepo as apiRepo } from '../test/factories';

const now = new Date('2026-12-22T15:00:00.000Z');

function reply(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(text, {
    status: init.status ?? 200,
    headers: { 'x-ratelimit-remaining': '55', ...init.headers },
  });
}

describe('usuário e repositório', () => {
  it.each([
    ['fulano', 'fulano'],
    ['@fulano', 'fulano'],
    ['https://github.com/fulano', 'fulano'],
    ['github.com/fulano/projeto', 'fulano'],
    ['  Fulano-Dev ', 'Fulano-Dev'],
    ['-fulano', undefined],
    ['fu lano', undefined],
    ['', undefined],
  ])('%s → %s', (input, user) => {
    expect(parseGithubUser(input)).toBe(user);
  });

  it('lê o link do repositório', () => {
    expect(parseRepoRef('https://github.com/fulano/api.git')).toEqual({
      owner: 'fulano',
      repo: 'api',
    });
    expect(parseRepoRef('github.com/fulano/api/tree/main')).toEqual({
      owner: 'fulano',
      repo: 'api',
    });
    expect(parseRepoRef('fulano/api')).toEqual({ owner: 'fulano', repo: 'api' });
    expect(parseRepoRef('https://gitlab.com/fulano/api')).toBeUndefined();
    expect(parseRepoRef(undefined)).toBeUndefined();
  });
});

describe('dados do repositório', () => {
  it('guarda o que importa e mantém o README e os commits já buscados', () => {
    const first = snapshotFromRepo(apiRepo({ homepage: 'javascript:alert(1)' }), now);
    expect(first).toMatchObject({
      repoId: 101,
      fullName: 'fulano/api-de-estoque',
      language: 'TypeScript',
      stars: 2,
      homepage: undefined,
      pushedAt: '2026-12-20T10:00:00.000Z',
      commitDays: {},
    });
    expect(needsDetails(first)).toBe(true);

    const detailed = {
      ...first,
      readme: 'Oi',
      commitDays: { '2026-12-20': 3 },
      languages: { TypeScript: 900 },
      recentCommits: [
        { sha: 'abc1234', message: 'feat: estoque', date: '2026-12-20T10:00:00.000Z' },
      ],
      detailsFor: first.pushedAt,
      detailsVersion: DETAILS_VERSION,
    };
    const again = snapshotFromRepo(apiRepo({ stargazers_count: 5 }), now, detailed);
    expect(again).toMatchObject({
      stars: 5,
      readme: 'Oi',
      commitDays: { '2026-12-20': 3 },
      languages: { TypeScript: 900 },
      recentCommits: [{ sha: 'abc1234' }],
    });
    expect(needsDetails(again)).toBe(false);

    // Guardado por uma versão antiga do painel: busca o que falta, mas não o README.
    const old = { ...again, detailsVersion: undefined, languages: undefined };
    expect(needsDetails(old)).toBe(true);
    expect(needsReadme(old)).toBe(false);

    const pushed = snapshotFromRepo(apiRepo({ pushed_at: '2026-12-22T09:00:00Z' }), now, detailed);
    expect(needsDetails(pushed)).toBe(true);
  });

  it('forks e licença; licença não reconhecida fica de fora', () => {
    expect(
      snapshotFromRepo(
        apiRepo({ forks_count: 4, license: { spdx_id: 'MIT', name: 'MIT License' } }),
        now,
      ),
    ).toMatchObject({ forks: 4, license: 'MIT' });
    expect(
      snapshotFromRepo(apiRepo({ license: { spdx_id: 'NOASSERTION', name: 'Other' } }), now)
        .license,
    ).toBe('Other');
    expect(snapshotFromRepo(apiRepo({ license: null }), now)).toMatchObject({
      forks: 0,
      license: undefined,
    });
  });

  it('últimos commits: do mais novo ao mais antigo, só os válidos, até 10', () => {
    const commits = Array.from({ length: 14 }, (_, i) => ({
      sha: `a${String(i).padStart(7, '0')}`,
      message: `commit ${i}`,
      date: `2026-12-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    }));
    commits.push({ sha: 'não-é-sha', message: 'x', date: '2026-12-21T12:00:00Z' });
    commits.push({ sha: 'b0000000', message: '', date: '2026-12-21T12:00:00Z' });
    const recent = recentCommitsFrom(commits);
    expect(recent).toHaveLength(10);
    expect(recent[0]).toEqual({
      sha: 'a0000013',
      message: 'commit 13',
      date: '2026-12-14T12:00:00.000Z',
    });
  });

  it('linguagens: só números válidos, da maior para a menor', () => {
    expect(languagesFrom({ CSS: 10, TypeScript: 500, Vazio: 0, Estranho: 'x' })).toEqual({
      TypeScript: 500,
      CSS: 10,
    });
    expect(Object.keys(languagesFrom({ TypeScript: 1, CSS: 3, HTML: 2 }))).toEqual([
      'CSS',
      'HTML',
      'TypeScript',
    ]);
    expect(languagesFrom(['x'])).toEqual({});
    expect(languagesFrom(null)).toEqual({});
  });

  it('conta commits por dia local, só no último ano', () => {
    expect(
      commitDaysFrom(
        [
          '2026-12-21T12:00:00Z',
          '2026-12-21T20:00:00Z',
          // 01:00 UTC ainda é o dia anterior em São Paulo.
          '2026-12-22T01:00:00Z',
          '2025-01-10T12:00:00Z',
          'não é data',
        ],
        '2026-12-22',
      ),
    ).toEqual({ '2026-12-21': 3 });
  });

  it('limpa o README: sem imagens, selos, HTML nem links de fora', () => {
    const readme = [
      '<!-- comentário -->',
      '[![CI](https://x/badge.svg)](https://x)',
      '# Projeto',
      '<p align="center"><img src="https://x/logo.png"></p>',
      'Veja a [documentação](https://docs.exemplo.com).',
      '![print](tela.png)',
      '```bash',
      'npm start',
      '```',
    ].join('\n');
    const clean = cleanReadme(readme);
    expect(clean).toContain('# Projeto');
    expect(clean).toContain('Veja a documentação.');
    expect(clean).toContain('npm start');
    expect(clean).not.toMatch(/https?:|<|badge|png/);
  });
});

describe('cliente da API', () => {
  it('lista só repositórios públicos válidos e informa o limite restante', async () => {
    const fetch = vi.fn(async () =>
      reply([apiRepo(), apiRepo({ id: 102, private: true }), { lixo: true }]),
    );
    const remaining = vi.fn();
    const client = createGithubClient({ fetch, onRemaining: remaining });
    const repos = await client.listRepos('fulano');
    expect(repos.map((r) => r.id)).toEqual([101]);
    expect(remaining).toHaveBeenCalledWith(55);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://api.github.com/users/fulano/repos?per_page=100&sort=pushed&type=owner',
    );
    // Sem cookies nem referência da página.
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('usuário que não existe, limite atingido e sem internet viram mensagens claras', async () => {
    const notFound = createGithubClient({ fetch: async () => reply({}, { status: 404 }) });
    await expect(notFound.listRepos('ninguem')).rejects.toThrow(
      'Não encontrei o usuário "ninguem"',
    );

    const reset = Math.floor(Date.parse('2026-12-22T16:30:00Z') / 1000);
    const limited = createGithubClient({
      fetch: async () =>
        reply(
          {},
          {
            status: 403,
            headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) },
          },
        ),
    });
    const error = await limited.listRepos('fulano').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GithubError);
    expect((error as GithubError).kind).toBe('rate-limit');
    expect(githubErrorMessage(error)).toMatch(/60 por hora.*Volta às 13:30/);

    const offline = createGithubClient({
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expect(offline.listRepos('fulano')).rejects.toThrow('Sem conexão');
  });

  it('README em texto puro; sem README, nada', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes('vazio') ? reply({}, { status: 404 }) : reply('# Olá'),
    );
    const client = createGithubClient({ fetch });
    expect(await client.readme('fulano/api')).toBe('# Olá');
    expect(await client.readme('fulano/vazio')).toBeUndefined();
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({ Accept: 'application/vnd.github.raw+json' });
  });

  it('commits: segue as páginas até a última e aceita repositório vazio', async () => {
    const commit = (date: string) => ({
      sha: 'abc1234def',
      commit: { message: 'feat: título\n\ncorpo da mensagem', author: { date } },
    });
    const pages = [
      Array.from({ length: 100 }, () => commit('2026-12-20T12:00:00Z')),
      Array.from({ length: 20 }, () => commit('2026-12-19T12:00:00Z')),
    ];
    const fetch = vi.fn(async (url: string) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return reply(pages[page - 1] ?? []);
    });
    const client = createGithubClient({ fetch });
    const commits = await client.commits('fulano/api', now);
    expect(commits).toHaveLength(120);
    // Só a primeira linha da mensagem.
    expect(commits[0]).toEqual({
      sha: 'abc1234def',
      message: 'feat: título',
      date: '2026-12-20T12:00:00Z',
    });
    expect(fetch).toHaveBeenCalledTimes(2);

    const empty = createGithubClient({ fetch: async () => reply({}, { status: 409 }) });
    expect(await empty.commits('fulano/novo', now)).toEqual([]);
  });

  it('linguagens do repositório; vazio ou sumido, nada', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes('sumiu')
        ? reply({}, { status: 404 })
        : reply({ TypeScript: 1200, Dockerfile: 30 }),
    );
    const client = createGithubClient({ fetch });
    expect(await client.languages('fulano/api')).toEqual({ TypeScript: 1200, Dockerfile: 30 });
    expect(await client.languages('fulano/sumiu')).toEqual({});
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://api.github.com/repos/fulano/api/languages',
    );
  });
});
