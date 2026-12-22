import { addDaysToLocalDate, daysBetween, toLocalDate, weekStart } from './dates';
import type { ProjectStatus } from './enums';
import { parseRepoRef, repoKey, snapshotFromRepo, type ApiRepo } from './github';
import type { GithubSnapshot, NewEntity, Project, Settings } from './types';

/** Repositório sem push há mais que isso entra como pausado, não em andamento. */
export const PAUSED_AFTER_DAYS = 90;

/** Projeto em andamento sem atividade há esses dias entra em alerta. */
export const DEFAULT_PROJECT_STALE_DAYS = 10;

export const projectStaleDaysOf = (settings: Pick<Settings, 'projectStaleDays'>) =>
  settings.projectStaleDays ?? DEFAULT_PROJECT_STALE_DAYS;

/** Ordem da lista: em andamento, ideias, pausados, finalizados. */
const STATUS_ORDER: Record<ProjectStatus, number> = { active: 0, idea: 1, paused: 2, done: 3 };

/**
 * Último dia com atividade: push no GitHub, commit, "Mexi hoje" ou a criação. Ligado ao
 * GitHub, vale a criação do repositório (adicionar hoje um repositório antigo não é mexer nele).
 */
export function projectLastActivity(project: Project): string {
  const github = project.github;
  const created = github?.repoCreatedAt ?? (github ? undefined : project.createdAt);
  const days = created ? [toLocalDate(new Date(created))] : [];
  if (project.workedOn) days.push(project.workedOn);
  if (github?.pushedAt) days.push(toLocalDate(new Date(github.pushedAt)));
  if (github) days.push(...Object.keys(github.commitDays));
  // Sem nenhuma data do GitHub: a criação no painel.
  if (days.length === 0) days.push(toLocalDate(new Date(project.createdAt)));
  return days.reduce((a, b) => (b > a ? b : a));
}

export function projectIdleDays(project: Project, today: string): number {
  return Math.max(0, daysBetween(projectLastActivity(project), today));
}

/** Só projeto em andamento fica "parado": ideia, pausado e finalizado não cobram. */
export function isProjectStale(project: Project, today: string, staleDays: number): boolean {
  return project.status === 'active' && projectIdleDays(project, today) >= staleDays;
}

export function sortProjects(projects: readonly Project[]): Project[] {
  return [...projects].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      projectLastActivity(b).localeCompare(projectLastActivity(a)) ||
      a.name.localeCompare(b.name, 'pt-BR'),
  );
}

/** Nome do projeto a partir do repositório: "stock-ledger-api" fica como está. */
export const repoName = (fullName: string) => fullName.split('/').pop() ?? fullName;

/** Tecnologias iniciais: a linguagem principal e os tópicos do repositório. */
export function stackFromGithub(github: GithubSnapshot): string[] {
  const seen = new Set<string>();
  const stack: string[] = [];
  for (const tech of [github.language, ...github.topics]) {
    const value = tech?.trim().slice(0, 40);
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    stack.push(value);
  }
  return stack.slice(0, 30);
}

/**
 * Projeto novo a partir de um repositório do GitHub. Arquivado entra como finalizado; sem
 * push há mais de 90 dias, como pausado (para não encher o alerta de parados).
 */
export function projectFromGithub(github: GithubSnapshot, today: string): NewEntity<Project> {
  const lastPush = github.pushedAt ? toLocalDate(new Date(github.pushedAt)) : undefined;
  const status: ProjectStatus = github.archived
    ? 'done'
    : lastPush && daysBetween(lastPush, today) > PAUSED_AFTER_DAYS
      ? 'paused'
      : 'active';
  return {
    name: repoName(github.fullName).slice(0, 120),
    status,
    description: github.description,
    repoUrl: github.url,
    siteUrl: github.homepage,
    stack: stackFromGithub(github),
    github,
  };
}

/** O repositório deste projeto, se houver: pelo id, pelo nome completo ou pelo link. */
export function findProjectForRepo(
  projects: readonly Project[],
  repo: Pick<ApiRepo, 'id' | 'full_name'>,
): Project | undefined {
  const key = repoKey(repo.full_name);
  return (
    projects.find((p) => p.github?.repoId === repo.id) ??
    projects.find((p) => p.github && repoKey(p.github.fullName) === key) ??
    projects.find((p) => {
      const ref = parseRepoRef(p.repoUrl);
      return ref !== undefined && repoKey(`${ref.owner}/${ref.repo}`) === key;
    })
  );
}

export interface GithubSyncPlan {
  /** Projetos já ligados, com os dados novos do GitHub (README e commits mantidos). */
  updates: { project: Project; github: GithubSnapshot }[];
  /** Repositórios que ainda não são projeto nem foram ignorados. */
  newRepos: ApiRepo[];
}

/** Junta a lista do GitHub com os projetos: o que atualizar e o que é novo. */
export function planGithubSync(
  projects: readonly Project[],
  repos: readonly ApiRepo[],
  ignored: readonly string[],
  now: Date,
): GithubSyncPlan {
  const skip = new Set(ignored.map(repoKey));
  const updates: GithubSyncPlan['updates'] = [];
  const newRepos: ApiRepo[] = [];
  for (const repo of repos) {
    const project = findProjectForRepo(projects, repo);
    if (project) updates.push({ project, github: snapshotFromRepo(repo, now, project.github) });
    else if (!skip.has(repoKey(repo.full_name))) newRepos.push(repo);
  }
  return { updates, newRepos };
}

// ---------- Quadriculado de commits ----------

export interface CommitDay {
  date: string;
  total: number;
  /** Commits do dia por projeto, do que mais teve ao que menos teve. */
  projects: { id: string; name: string; count: number }[];
}

export interface CommitCalendar {
  /** Uma coluna por semana (segunda a domingo), da mais antiga à atual. */
  weeks: CommitDay[][];
  activeDays: number;
  total: number;
}

/** Commits por dia nas últimas `weeks` semanas, somando os projetos dados. */
export function commitCalendar(
  projects: readonly Project[],
  today: string,
  weeks = 52,
): CommitCalendar {
  const start = addDaysToLocalDate(weekStart(today), -(weeks - 1) * 7);
  const byDate = new Map<string, CommitDay>();
  let total = 0;
  for (const project of projects) {
    for (const [date, count] of Object.entries(project.github?.commitDays ?? {})) {
      if (date < start || date > today) continue;
      const day = byDate.get(date) ?? { date, total: 0, projects: [] };
      day.total += count;
      day.projects.push({ id: project.id, name: project.name, count });
      byDate.set(date, day);
      total += count;
    }
  }
  for (const day of byDate.values()) {
    day.projects.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'));
  }
  const columns: CommitDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const column: CommitDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDaysToLocalDate(start, w * 7 + d);
      column.push(byDate.get(date) ?? { date, total: 0, projects: [] });
    }
    columns.push(column);
  }
  return { weeks: columns, activeDays: byDate.size, total };
}

/** Intensidade de 0 a 4 para colorir o quadriculado. */
export function commitLevel(total: number): 0 | 1 | 2 | 3 | 4 {
  if (total === 0) return 0;
  if (total <= 2) return 1;
  if (total <= 5) return 2;
  if (total <= 9) return 3;
  return 4;
}
