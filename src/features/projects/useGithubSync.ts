import { useCallback, useState } from 'react';
import { useData } from '../../app/contexts';
import { toLocalDate } from '../../domain/dates';
import {
  DETAILS_VERSION,
  GithubError,
  cleanReadme,
  commitDaysFrom,
  createGithubClient,
  githubErrorMessage,
  needsDetails,
  needsReadme,
  parseRepoRef,
  recentCommitsFrom,
  repoKey,
  snapshotFromRepo,
  type ApiRepo,
  type GithubClient,
} from '../../domain/github';
import { planGithubSync, projectFromGithub } from '../../domain/projects';
import type { GithubSnapshot, Project } from '../../domain/types';

/** Busca sozinha ao abrir Projetos só se a última busca tiver mais que isso. */
export const AUTO_SYNC_AFTER_MS = 6 * 60 * 60 * 1000;

export interface SyncState {
  busy: boolean;
  error?: string;
  /** Aviso que não impede o resto (ex.: limite atingido no meio). */
  notice?: string;
  /** Consultas que ainda restam nesta hora (o GitHub informa a cada resposta). */
  remaining?: number;
}

// Repositórios novos da última busca: ficam guardados enquanto o app está aberto.
let sessionNewRepos: { user: string; repos: ApiRepo[] } | undefined;

/**
 * README, commits e linguagens do repositório. Se o limite acabar, devolve o que já tinha.
 * `force` busca tudo mesmo sem push novo (pedido à mão).
 */
async function withDetails(
  client: GithubClient,
  github: GithubSnapshot,
  now: Date,
  force = false,
): Promise<{ github: GithubSnapshot; limited: boolean }> {
  if (!force && !needsDetails(github)) return { github, limited: false };
  try {
    const readme =
      force || needsReadme(github)
        ? await client
            .readme(github.fullName)
            .then((text) => (text ? cleanReadme(text) || undefined : undefined))
        : github.readme;
    const commits = await client.commits(github.fullName, now);
    const languages = await client.languages(github.fullName);
    return {
      github: {
        ...github,
        readme,
        commitDays: commitDaysFrom(
          commits.map((c) => c.date),
          toLocalDate(now),
        ),
        recentCommits: recentCommitsFrom(commits),
        languages,
        detailsFor: github.pushedAt,
        detailsVersion: DETAILS_VERSION,
      },
      limited: false,
    };
  } catch (error) {
    if (error instanceof GithubError && error.kind === 'rate-limit') {
      return { github, limited: true };
    }
    throw error;
  }
}

const limitNotice = (count: number) =>
  `O limite do GitHub (60 consultas por hora sem login) acabou: faltou o README, os commits e as linguagens de ${
    count === 1 ? '1 projeto' : `${count} projetos`
  }. Clique em "Atualizar do GitHub" daqui a pouco para completar.`;

/** Liga os projetos ao GitHub: só lê repositórios públicos, sem chave. */
export function useGithubSync() {
  const { store, settings } = useData();
  const [state, setState] = useState<SyncState>({ busy: false });
  const [newRepos, setNewRepos] = useState<ApiRepo[]>(() =>
    sessionNewRepos && sessionNewRepos.user === settings.githubUser ? sessionNewRepos.repos : [],
  );

  const keepNewRepos = useCallback((user: string, repos: ApiRepo[]) => {
    sessionNewRepos = { user, repos };
    setNewRepos(repos);
  }, []);

  const client = useCallback(
    () =>
      createGithubClient({
        onRemaining: (remaining) => setState((s) => ({ ...s, remaining })),
      }),
    [],
  );

  /** Atualiza todos os projetos ligados e lista os repositórios novos. */
  const sync = useCallback(
    async (user: string) => {
      setState((s) => ({ ...s, busy: true, error: undefined, notice: undefined }));
      const github = client();
      const now = new Date();
      try {
        const repos = await github.listRepos(user);
        const current = await store.settings.get();
        const plan = planGithubSync(
          await store.projects.list(),
          repos,
          current.githubIgnored ?? [],
          now,
        );
        let limited = 0;
        let stop = false;
        for (const { project, github: fresh } of plan.updates) {
          // Depois do limite, guarda só os dados da lista (README e commits ficam para depois).
          const result = stop
            ? { github: fresh, limited: needsDetails(fresh) }
            : await withDetails(github, fresh, now);
          if (result.limited) {
            limited++;
            stop = true;
          }
          await store.projects.update(project.id, linkPatch(project, result.github));
        }
        await store.settings.update({ githubUser: user, githubSyncedAt: now.toISOString() });
        keepNewRepos(user, plan.newRepos);
        setState((s) => ({
          ...s,
          busy: false,
          notice: limited > 0 ? limitNotice(limited) : undefined,
        }));
        return true;
      } catch (error) {
        setState((s) => ({ ...s, busy: false, error: githubErrorMessage(error) }));
        return false;
      }
    },
    [client, keepNewRepos, store],
  );

  /** Vira projeto: cria com os dados do GitHub, README e commits. */
  const addRepos = useCallback(
    async (repos: ApiRepo[]) => {
      if (repos.length === 0) return [];
      setState((s) => ({ ...s, busy: true, error: undefined, notice: undefined }));
      const github = client();
      const now = new Date();
      const created: Project[] = [];
      let limited = 0;
      try {
        for (const repo of repos) {
          const snapshot = snapshotFromRepo(repo, now);
          const result =
            limited > 0
              ? { github: snapshot, limited: needsDetails(snapshot) }
              : await withDetails(github, snapshot, now);
          if (result.limited) limited++;
          created.push(
            await store.projects.create(projectFromGithub(result.github, toLocalDate(now))),
          );
        }
        setState((s) => ({
          ...s,
          busy: false,
          notice: limited > 0 ? limitNotice(limited) : undefined,
        }));
      } catch (error) {
        setState((s) => ({ ...s, busy: false, error: githubErrorMessage(error) }));
      }
      const added = new Set(created.map((p) => p.github?.repoId));
      const user = settings.githubUser ?? '';
      keepNewRepos(
        user,
        newRepos.filter((r) => !added.has(r.id)),
      );
      return created;
    },
    [client, keepNewRepos, newRepos, settings.githubUser, store],
  );

  /** Não quero como projeto: somem da lista de novos e não voltam. */
  const ignoreRepos = useCallback(
    async (repos: ApiRepo[]) => {
      const current = await store.settings.get();
      const ignored = new Set(current.githubIgnored ?? []);
      for (const repo of repos) ignored.add(repoKey(repo.full_name));
      await store.settings.update({ githubIgnored: [...ignored] });
      const gone = new Set(repos.map((r) => r.id));
      keepNewRepos(
        settings.githubUser ?? '',
        newRepos.filter((r) => !gone.has(r.id)),
      );
    },
    [keepNewRepos, newRepos, settings.githubUser, store],
  );
  const ignoreRepo = useCallback((repo: ApiRepo) => ignoreRepos([repo]), [ignoreRepos]);

  /** Busca um projeto pelo link do repositório (serve para repositório de outra pessoa). */
  const syncProject = useCallback(
    async (project: Project) => {
      const ref = project.github
        ? parseRepoRef(project.github.fullName)
        : parseRepoRef(project.repoUrl);
      if (!ref) {
        setState((s) => ({ ...s, error: 'Cole o link do repositório (github.com/usuario/repo).' }));
        return false;
      }
      setState((s) => ({ ...s, busy: true, error: undefined, notice: undefined }));
      const github = client();
      const now = new Date();
      try {
        const repo = await github.getRepo(ref);
        const fresh = snapshotFromRepo(repo, now, project.github);
        // Pedido à mão: busca README, commits e linguagens mesmo sem push novo.
        const result = await withDetails(github, fresh, now, true);
        await store.projects.update(project.id, linkPatch(project, result.github));
        setState((s) => ({
          ...s,
          busy: false,
          notice: result.limited ? limitNotice(1) : undefined,
        }));
        return true;
      } catch (error) {
        setState((s) => ({ ...s, busy: false, error: githubErrorMessage(error) }));
        return false;
      }
    },
    [client, store],
  );

  return { state, newRepos, sync, addRepos, ignoreRepo, ignoreRepos, syncProject };
}

/** Dados do GitHub no projeto; descrição e links só preenchem o que estiver vazio. */
function linkPatch(project: Project, github: GithubSnapshot) {
  return {
    github,
    repoUrl: project.repoUrl ?? github.url,
    siteUrl: project.siteUrl ?? github.homepage,
    description: project.description ?? github.description,
  };
}
