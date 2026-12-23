import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../app/ConfirmProvider';
import { DataProvider } from '../../app/DataProvider';
import { ToastProvider } from '../../app/ToastProvider';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { makeApiRepo } from '../../test/factories';
import { ProjectPage } from './ProjectPage';
import { ProjectsPage } from './ProjectsPage';

vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

const recent = new Date(Date.now() - 2 * 86_400_000).toISOString();

const REPOS = [
  makeApiRepo({
    id: 1,
    full_name: 'fulano/api-de-estoque',
    pushed_at: recent,
    license: { spdx_id: 'MIT', name: 'MIT License' },
  }),
  makeApiRepo({
    id: 2,
    full_name: 'fulano/curso-fork',
    fork: true,
    description: 'Fork de um curso',
    pushed_at: recent,
  }),
];

function reply(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'x-ratelimit-remaining': '50', ...headers },
  });
}

/** API do GitHub de mentira: lista, README, commits e linguagens. */
function fakeGithub() {
  const calls: string[] = [];
  const fetch = vi.fn(async (url: string) => {
    calls.push(url);
    const path = new URL(url).pathname;
    if (path === '/users/fulano/repos') return reply(REPOS);
    if (path === '/users/ninguem/repos') return reply({ message: 'Not Found' }, 404);
    if (path.endsWith('/readme'))
      return reply('# API de estoque\n\n![selo](https://x/y.svg)\nTexto.');
    if (path.endsWith('/commits')) {
      return reply([
        {
          sha: 'a1b2c3d4e5',
          commit: { message: 'feat: cadastro de produtos', author: { date: recent } },
        },
      ]);
    }
    if (path.endsWith('/languages')) return reply({ TypeScript: 3000, CSS: 1000 });
    return reply({}, 404);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, calls };
}

function renderAt(store: DexieDataStore, path = '/projetos') {
  return render(
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/projetos" element={<ProjectsPage />} />
              <Route path="/projetos/:projectId" element={<ProjectPage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>,
  );
}

const newStore = () => new DexieDataStore(new CareerDatabase(`test-projects-${Math.random()}`));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Projetos ligados ao GitHub', () => {
  it('sem usuário, não chama o GitHub; ao ligar, lista os novos e adiciona com README e commits', async () => {
    const user = userEvent.setup();
    const { fetch, calls } = fakeGithub();
    const store = newStore();
    renderAt(store);

    const input = await screen.findByLabelText('Usuário do GitHub');
    expect(fetch).not.toHaveBeenCalled();

    await user.type(input, 'ninguem');
    await user.click(screen.getByRole('button', { name: 'Buscar repositórios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não encontrei o usuário "ninguem" no GitHub.',
    );

    await user.clear(input);
    await user.type(input, 'https://github.com/fulano');
    await user.click(screen.getByRole('button', { name: 'Buscar repositórios' }));

    const panel = await screen.findByRole('region', { name: /Novos no GitHub/ });
    expect(within(panel).getByText('curso-fork')).toBeInTheDocument();
    expect(within(panel).getByText('fork')).toBeInTheDocument();
    // Só o nome de usuário vai para o GitHub.
    expect(calls.every((url) => url.startsWith('https://api.github.com/'))).toBe(true);
    expect((await store.settings.get()).githubUser).toBe('fulano');

    // Ignorar: some e não volta.
    await user.click(within(panel).getByRole('button', { name: 'Ignorar curso-fork' }));
    await vi.waitFor(async () =>
      expect((await store.settings.get()).githubIgnored).toEqual(['fulano/curso-fork']),
    );
    await vi.waitFor(() => expect(within(panel).queryByText('curso-fork')).not.toBeInTheDocument());

    await user.click(within(panel).getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByRole('link', { name: 'api-de-estoque' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Novos no GitHub/ })).not.toBeInTheDocument();
    const [project] = await store.projects.list();
    expect(project).toMatchObject({
      name: 'api-de-estoque',
      status: 'active',
      repoUrl: 'https://github.com/fulano/api-de-estoque',
      stack: ['TypeScript', 'nodejs', 'postgresql'],
    });
    // README limpo (sem a imagem de fora) e o commit no quadriculado.
    expect(project?.github?.readme).toBe('# API de estoque\n\nTexto.');
    expect(Object.values(project?.github?.commitDays ?? {})).toEqual([1]);
    expect(project?.github?.languages).toEqual({ TypeScript: 3000, CSS: 1000 });
    expect(screen.getByText('Parado há 2 dias')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Atividade no último ano: 1 commit/ }),
    ).toBeInTheDocument();
    // O cartão mostra as linguagens e o último commit.
    expect(
      screen.getAllByRole('img', { name: 'Linguagens: TypeScript 75%, CSS 25%' }),
    ).toHaveLength(2);
    expect(screen.getAllByText('feat: cadastro de produtos').length).toBeGreaterThan(0);

    // Na página do projeto: a lista dos últimos commits, com link para o GitHub.
    await user.click(screen.getByRole('link', { name: 'api-de-estoque' }));
    const sha = await screen.findByRole('link', { name: 'Abrir o commit a1b2c3d no GitHub' });
    expect(sha).toHaveAttribute(
      'href',
      'https://github.com/fulano/api-de-estoque/commit/a1b2c3d4e5',
    );
    expect(screen.getByText('MIT')).toBeInTheDocument();
  });

  it('com projetos, os repositórios que sobraram ficam numa linha; "Ignorar todos" some com eles', async () => {
    const user = userEvent.setup();
    fakeGithub();
    const store = newStore();
    await store.projects.create({ name: 'Ideia', status: 'idea', stack: [] });
    await store.settings.update({ githubUser: 'fulano', githubSyncedAt: new Date().toISOString() });
    renderAt(store);
    await user.click(await screen.findByRole('button', { name: 'Atualizar do GitHub' }));

    expect(
      await screen.findByText('2 repositórios do GitHub ainda não estão no painel.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Novos no GitHub/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver e escolher' }));
    const panel = await screen.findByRole('region', { name: /Novos no GitHub/ });
    await user.click(within(panel).getByRole('button', { name: 'Ignorar todos' }));
    await vi.waitFor(async () =>
      expect((await store.settings.get()).githubIgnored).toEqual([
        'fulano/api-de-estoque',
        'fulano/curso-fork',
      ]),
    );
    await vi.waitFor(() =>
      expect(screen.queryByRole('region', { name: /Novos no GitHub/ })).not.toBeInTheDocument(),
    );
  });

  it('agrupa por status; pausados começam recolhidos e o grupo lembra se foi aberto', async () => {
    const user = userEvent.setup();
    fakeGithub();
    localStorage.removeItem('painel.projetos.recolhidos');
    const store = newStore();
    await store.projects.create({ name: 'Ativo', status: 'active', stack: [] });
    await store.projects.create({ name: 'Antigo', status: 'paused', stack: [] });
    const view = renderAt(store);

    const active = (await screen.findByText('Em andamento', { selector: 'h3' })).closest('details');
    const paused = screen.getByText('Pausados', { selector: 'h3' }).closest('details');
    expect(active).toHaveAttribute('open');
    expect(paused).not.toHaveAttribute('open');
    expect(screen.queryByText('Finalizados', { selector: 'h3' })).not.toBeInTheDocument();

    await user.click(screen.getByText('Pausados', { selector: 'h3' }));
    await vi.waitFor(() => expect(paused).toHaveAttribute('open'));
    view.unmount();

    renderAt(store);
    const again = (await screen.findByText('Pausados', { selector: 'h3' })).closest('details');
    expect(again).toHaveAttribute('open');
    localStorage.removeItem('painel.projetos.recolhidos');
  });

  it('atualizar de novo sem push novo não busca README nem commits outra vez', async () => {
    const user = userEvent.setup();
    const { calls } = fakeGithub();
    const store = newStore();
    await store.settings.update({ githubUser: 'fulano', githubSyncedAt: new Date().toISOString() });
    renderAt(store);
    await user.click(await screen.findByRole('button', { name: 'Atualizar do GitHub' }));
    const panel = await screen.findByRole('region', { name: /Novos no GitHub/ });
    await user.click(within(panel).getByRole('button', { name: /Adicionar todos/ }));
    await screen.findByRole('link', { name: 'curso-fork' });
    const detailCalls = () => calls.filter((url) => /readme|commits/.test(url)).length;
    expect(detailCalls()).toBe(4);

    await user.click(screen.getByRole('button', { name: 'Atualizar do GitHub' }));
    await vi.waitFor(() => expect(calls.filter((url) => url.includes('/users/'))).toHaveLength(2));
    await screen.findByRole('button', { name: 'Atualizar do GitHub' });
    expect(detailCalls()).toBe(4);
  });

  it('limite do GitHub: avisa e guarda o que deu para buscar', async () => {
    const user = userEvent.setup();
    const reset = String(Math.floor(Date.now() / 1000) + 1800);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        new URL(url).pathname === '/users/fulano/repos'
          ? reply(REPOS.slice(0, 1))
          : reply({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }),
      ),
    );
    const store = newStore();
    await store.settings.update({ githubUser: 'fulano', githubSyncedAt: new Date().toISOString() });
    renderAt(store);
    await user.click(await screen.findByRole('button', { name: 'Atualizar do GitHub' }));
    const panel = await screen.findByRole('region', { name: /Novos no GitHub/ });
    await user.click(within(panel).getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText(/60 consultas por hora/)).toBeInTheDocument();
    const [project] = await store.projects.list();
    expect(project?.github?.readme).toBeUndefined();
    expect(project?.github?.detailsFor).toBeUndefined();
  });

  it('abre sozinho a busca se a última for antiga, e não se for recente', async () => {
    const { fetch } = fakeGithub();
    const store = newStore();
    await store.settings.update({ githubUser: 'fulano', githubSyncedAt: new Date().toISOString() });
    const recentView = renderAt(store);
    await screen.findByRole('button', { name: 'Atualizar do GitHub' });
    expect(fetch).not.toHaveBeenCalled();
    recentView.unmount();

    await store.settings.update({
      githubSyncedAt: new Date(Date.now() - 7 * 3_600_000).toISOString(),
    });
    renderAt(store);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  });

  it('projeto sem repositório: "Mexi hoje", status e alerta de parado', async () => {
    const user = userEvent.setup();
    fakeGithub();
    const store = newStore();
    const old = await store.projects.create({
      name: 'App de estudos',
      status: 'active',
      stack: [],
    });
    // Criado há 20 dias: passa do alerta de 10.
    const db = (store as unknown as { db: CareerDatabase }).db;
    await db.projects.update(old.id, {
      createdAt: new Date(Date.now() - 20 * 86_400_000).toISOString(),
    });

    renderAt(store);
    expect(await screen.findByText('Parado há 20 dias')).toBeInTheDocument();
    expect(
      screen.getByText('1 projeto em andamento está parado há 10 dias ou mais.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'App de estudos' }));
    await user.click(await screen.findByRole('button', { name: 'Mexi hoje' }));
    expect(await screen.findByRole('button', { name: 'Mexeu hoje' })).toBeDisabled();
    expect(screen.getByText('Mexido hoje')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pausado' }));
    await vi.waitFor(async () => expect((await store.projects.get(old.id))?.status).toBe('paused'));
  });
});
