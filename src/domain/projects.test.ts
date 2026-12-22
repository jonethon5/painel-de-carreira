import { describe, expect, it } from 'vitest';
import { makeApiRepo, makeProject } from '../test/factories';
import { snapshotFromRepo } from './github';
import {
  commitCalendar,
  isProjectStale,
  planGithubSync,
  projectFromGithub,
  projectIdleDays,
  projectLastActivity,
  sortProjects,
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
