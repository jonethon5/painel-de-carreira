import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { DataProvider } from '../../app/DataProvider';
import { ToastProvider } from '../../app/ToastProvider';
import { newApplication } from '../../domain/applications';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { TechDemandCard } from './TechDemandCard';

const job = (required: string[], desirable: string[] = []) =>
  [
    'Requisitos:',
    ...required.map((r) => `- ${r}`),
    '',
    'Desejável:',
    ...desirable.map((d) => `- ${d}`),
  ].join('\n');

async function setup() {
  const db = new CareerDatabase(`test-demand-${Math.random()}`);
  const store = new DexieDataStore(db);
  const now = new Date();
  const add = (role: string, jobDescription: string | undefined, status = 'applied' as const) =>
    store.applications.create(
      newApplication(
        {
          company: 'Empresa',
          role,
          source: 'linkedin',
          type: 'junior',
          workModel: 'remote',
          status,
          jobDescription,
        },
        now,
      ),
    );
  await add('Back-end', job(['React', 'Node.js', 'SQL'], ['AWS']));
  await add('Full stack', job(['React', 'Java'], ['AWS']));
  await store.applications.create(
    newApplication(
      {
        company: 'Antiga',
        role: 'Front',
        source: 'linkedin',
        type: 'junior',
        workModel: 'remote',
        status: 'closed',
        jobDescription: job(['React', 'Angular']),
      },
      now,
    ),
  );
  await add('Sem descrição', undefined);
  await db.resumes.add({
    id: 'cv',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    name: 'Back-end',
    fileName: 'cv.pdf',
    mimeType: 'application/pdf',
    size: 1000,
    text: 'Projetos\nAPI REST com Node.js e PostgreSQL.\n\nHabilidades\nNode.js, SQL',
  });
  await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
  render(
    <DataProvider store={store}>
      <ToastProvider>
        <MemoryRouter>
          <TechDemandCard />
        </MemoryRouter>
      </ToastProvider>
    </DataProvider>,
  );
  return store;
}

describe('ranking do que as vagas pedem', () => {
  it('lista o que falta, liga à trilha, anota lacuna e filtra as abertas', async () => {
    const user = userEvent.setup();
    const store = await setup();

    const card = await screen.findByRole('region', {
      name: /^O que as vagas pedem e falta no currículo/,
    });
    const rows = await within(card).findAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('React');
    expect(rows[0]).toHaveTextContent('3 de 3');
    expect(rows[0]).toHaveTextContent('Falta');
    expect(within(card).queryByText('Node.js', { selector: 'strong' })).not.toBeInTheDocument();
    expect(within(card).getByText(/Você já mostra:/).parentElement).toHaveTextContent(
      'Node.js (1 vaga)',
    );
    expect(
      within(card).getByText('Ficaram de fora: 1 candidatura sem descrição da vaga (1 no total).'),
    ).toBeInTheDocument();

    // Java já tem trilha: vira link.
    expect(within(card).getByRole('link', { name: 'Abrir a trilha Java' })).toBeInTheDocument();

    // AWS vira lacuna e o botão muda.
    await user.click(within(card).getByRole('button', { name: 'Anotar AWS como lacuna' }));
    expect(
      await within(card).findByRole('link', { name: 'AWS já está nas lacunas' }),
    ).toBeInTheDocument();
    const [gap] = await store.gaps.list();
    expect(gap).toMatchObject({
      title: 'AWS',
      context: expect.stringContaining('Pedido em 2 de 3 vagas'),
    });

    // Só as abertas: a vaga encerrada (Angular) sai.
    expect(within(card).getByText('Angular')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Só as abertas (3)' }));
    expect(within(card).queryByText('Angular')).not.toBeInTheDocument();
    expect(within(card).getAllByRole('listitem')[0]).toHaveTextContent('2 de 2');
  });
});
