import { describe, expect, it } from 'vitest';
import { makeApiRepo, makeProject } from '../test/factories';
import { snapshotFromRepo } from './github';
import {
  combinedLanguages,
  commitCalendar,
  formatShare,
  isProjectStale,
  languageShares,
  projectsSummary,
  planGithubSync,
  projectFromGithub,
  projectIdleDays,
  projectLastActivity,
  sortProjects,
  weeklyCommits,
} from './projects';

const now = new Date('2026-12-22T15:00:00.000Z');
const today = '2026-12-22';
const snapshot = (overrides: Parameters<typeof makeApiRepo>[0] = {}) =>
  snapshotFromRepo(makeApiRepo(overrides), now);

describe('atividade do projeto', () => {
  it('vale o mais recente entre criação, "Mexi hoje", push e commits', () => {
    const project = makeProject({
      createdAt: '2026-11-01T12:00:00.000Z',
      workedOn: '2026-12-05',
      github: {
        ...snapshot({ pushed_at: '2026-12-10T12:00:00Z' }),
        commitDays: { '2026-12-12': 2 },
      },
    });
    expect(projectLastActivity(project)).toBe('2026-12-12');
    expect(projectIdleDays(project, today)).toBe(10);
  });

  it('repositório antigo adicionado hoje continua parado', () => {
    const project = makeProject({
      createdAt: now.toISOString(),
      github: snapshot({ pushed_at: '2026-11-02T12:00:00Z', created_at: '2026-10-01T12:00:00Z' }),
    });
    expect(projectIdleDays(project, today)).toBe(50);
  });

  it('só projeto em andamento fica parado', () => {
    const old = { createdAt: '2026-11-01T12:00:00.000Z' };
    expect(isProjectStale(makeProject({ ...old, status: 'active' }), today, 10)).toBe(true);
    expect(isProjectStale(makeProject({ ...old, status: 'idea' }), today, 10)).toBe(false);
    expect(isProjectStale(makeProject({ ...old, status: 'paused' }), today, 10)).toBe(false);
    expect(
      isProjectStale(makeProject({ ...old, status: 'active', workedOn: today }), today, 10),
    ).toBe(false);
  });

  it('ordena por status e depois pelo mais mexido', () => {
    const list = [
      makeProject({ name: 'Feito', status: 'done' }),
      makeProject({ name: 'Antigo', createdAt: '2026-10-01T12:00:00.000Z' }),
      makeProject({ name: 'Ideia', status: 'idea' }),
      makeProject({ name: 'Recente', workedOn: '2026-12-20' }),
    ];
    expect(sortProjects(list).map((p) => p.name)).toEqual(['Recente', 'Antigo', 'Ideia', 'Feito']);
  });
});

describe('repositório vira projeto', () => {
  it('nome do repositório, tecnologias sem repetir e arquivado como finalizado', () => {
    const fields = projectFromGithub(
      snapshot({ language: 'TypeScript', topics: ['typescript', 'express'], archived: true }),
      today,
    );
    expect(fields).toMatchObject({
      name: 'api-de-estoque',
      status: 'done',
      repoUrl: 'https://github.com/fulano/api-de-estoque',
      stack: ['TypeScript', 'express'],
    });
  });

  it('com push recente entra em andamento; parado há mais de 90 dias, pausado', () => {
    expect(projectFromGithub(snapshot({ pushed_at: '2026-12-01T12:00:00Z' }), today).status).toBe(
      'active',
    );
    expect(projectFromGithub(snapshot({ pushed_at: '2024-08-21T12:00:00Z' }), today).status).toBe(
      'paused',
    );
  });
});

describe('planGithubSync', () => {
  it('liga pelo id (mesmo renomeado), pelo nome ou pelo link; o resto é novo', () => {
    const byId = makeProject({ github: snapshot({ id: 1, full_name: 'fulano/nome-antigo' }) });
    const byLink = makeProject({ repoUrl: 'https://github.com/Fulano/Site' });
    const plan = planGithubSync(
      [byId, byLink],
      [
        makeApiRepo({ id: 1, full_name: 'fulano/nome-novo' }),
        makeApiRepo({ id: 2, full_name: 'fulano/site' }),
        makeApiRepo({ id: 3, full_name: 'fulano/novo' }),
        makeApiRepo({ id: 4, full_name: 'fulano/Ignorado' }),
      ],
      ['fulano/ignorado'],
      now,
    );
    expect(plan.updates.map((u) => [u.project.id, u.github.fullName])).toEqual([
      [byId.id, 'fulano/nome-novo'],
      [byLink.id, 'fulano/site'],
    ]);
    expect(plan.newRepos.map((r) => r.id)).toEqual([3]);
  });

  it('mantém o README e os commits já guardados', () => {
    const project = makeProject({
      github: { ...snapshot(), readme: 'Guardado', commitDays: { '2026-12-01': 4 } },
    });
    const [update] = planGithubSync(
      [project],
      [makeApiRepo({ stargazers_count: 9 })],
      [],
      now,
    ).updates;
    expect(update?.github).toMatchObject({
      stars: 9,
      readme: 'Guardado',
      commitDays: { '2026-12-01': 4 },
    });
  });
});

describe('commitCalendar', () => {
  it('soma os projetos por dia e mostra quem mais commitou primeiro', () => {
    const a = makeProject({
      name: 'A',
      github: { ...snapshot(), commitDays: { '2026-12-21': 1, '2026-12-20': 2, '2025-01-01': 9 } },
    });
    const b = makeProject({
      name: 'B',
      github: { ...snapshot(), commitDays: { '2026-12-21': 3 } },
    });
    const calendar = commitCalendar([a, b], today);
    expect(calendar.weeks).toHaveLength(52);
    expect(calendar.weeks.every((week) => week.length === 7)).toBe(true);
    expect(calendar.total).toBe(6);
    expect(calendar.activeDays).toBe(2);
    const day = calendar.weeks.flat().find((d) => d.date === '2026-12-21');
    expect(day?.total).toBe(4);
    expect(day?.projects.map((p) => p.name)).toEqual(['B', 'A']);
  });
});

describe('resumo, linguagens e commits por semana', () => {
  it('commits por semana: 12 semanas, a atual por último', () => {
    // 2026-12-22 é terça: a semana atual começa em 2026-12-21.
    const project = makeProject({
      github: {
        ...snapshot(),
        commitDays: {
          '2026-12-22': 2,
          '2026-12-21': 1,
          '2026-12-14': 4,
          '2026-10-05': 5,
          '2026-10-04': 9,
        },
      },
    });
    const weeks = weeklyCommits([project], today);
    expect(weeks).toHaveLength(12);
    expect(weeks[11]).toEqual({ week: '2026-12-21', count: 3 });
    expect(weeks[10]).toEqual({ week: '2026-12-14', count: 4 });
    expect(weeks[0]).toEqual({ week: '2026-10-05', count: 5 });
    // 04/10 é da semana anterior à primeira: fica de fora.
    expect(weeks.reduce((sum, w) => sum + w.count, 0)).toBe(12);
  });

  it('linguagens: as maiores primeiro, o resto em "Outras"', () => {
    expect(languageShares({ CSS: 100, TypeScript: 700, HTML: 200 })).toEqual([
      { name: 'TypeScript', share: 0.7 },
      { name: 'HTML', share: 0.2 },
      { name: 'CSS', share: 0.1 },
    ]);
    const shares = languageShares({ A: 50, B: 30, C: 10, D: 6, E: 4 }, 2);
    expect(shares.map((s) => s.name)).toEqual(['A', 'B', 'Outras']);
    expect(shares[2]?.share).toBeCloseTo(0.2);
    expect(languageShares(undefined)).toEqual([]);
    expect(languageShares({ Vazio: 0 })).toEqual([]);
    expect(formatShare(0.004)).toBe('<1%');
    expect(formatShare(0.715)).toBe('72%');
  });

  it('soma as linguagens dos projetos', () => {
    expect(
      combinedLanguages([
        makeProject({ github: { ...snapshot(), languages: { TypeScript: 10, CSS: 5 } } }),
        makeProject({ github: { ...snapshot(), languages: { TypeScript: 3 } } }),
        makeProject(),
      ]),
    ).toEqual({ TypeScript: 13, CSS: 5 });
  });

  it('resumo: em andamento, commits em 30 dias e o último commit', () => {
    const api = makeProject({
      name: 'api',
      github: {
        ...snapshot({ pushed_at: '2026-12-20T10:00:00Z' }),
        commitDays: { '2026-12-20': 2, '2026-11-23': 1, '2026-11-22': 7 },
        recentCommits: [
          { sha: 'abc1234', message: 'feat: login', date: '2026-12-20T10:00:00.000Z' },
        ],
      },
    });
    const site = makeProject({
      name: 'site',
      status: 'paused',
      github: {
        ...snapshot({ pushed_at: '2026-12-21T10:00:00Z' }),
        commitDays: { '2026-12-20': 1 },
      },
    });
    const summary = projectsSummary([api, site], today);
    expect(summary).toMatchObject({ total: 2, active: 1, commits30: 4, activeDays30: 2 });
    // Sem a lista de commits, vale o push (mais recente que o commit do outro).
    expect(summary.last?.date).toBe('2026-12-21T10:00:00.000Z');
    expect(summary.last?.message).toBeUndefined();
    expect(summary.last?.project.name).toBe('site');
    expect(projectsSummary([api], today).last).toMatchObject({ message: 'feat: login' });
    expect(projectsSummary([], today).last).toBeUndefined();
  });
});
