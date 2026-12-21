import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataContext, ToastContext, type DataState } from '../../app/contexts';
import type { Resume } from '../../domain/types';
import { ResumeMatchPanel } from './ResumeMatchPanel';

function makeResume(id: string, name: string, text?: string): Resume {
  return {
    id,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    name,
    fileName: `${id}.pdf`,
    mimeType: 'application/pdf',
    size: 100,
    text,
  };
}

const job = 'Requisitos:\n- Java, Spring Boot, PostgreSQL e Docker\nDiferencial:\n- AWS';
const node = makeResume(
  'node',
  'Back-end Node',
  'Experiência\nDesenvolvi APIs em Node.js com TypeScript e Docker.\nCompetências\nGit',
);
const java = makeResume(
  'java',
  'Estágio Java',
  'Projetos\nCriei uma API em Java com Spring Boot e PostgreSQL, rodando em Docker.\nCompetências\nAWS',
);
const pdf = makeResume('pdf', 'Só PDF');

function renderPanel(
  resumes: Resume[],
  resumeId: string,
  onPick = vi.fn(),
  files: Record<string, { data: ArrayBuffer; mimeType: string }> = {},
) {
  const store = {
    resumes: {
      getFile: vi.fn((id: string) => Promise.resolve(files[id])),
      update: vi.fn(() => Promise.resolve()),
    },
  };
  render(
    <DataContext.Provider value={{ resumes, store } as unknown as DataState}>
      <ToastContext.Provider value={() => undefined}>
        <ResumeMatchPanel
          jobDescription={job}
          resumeId={resumeId}
          company="Acme"
          role="Back-end Júnior"
          onPickResume={onPick}
        />
      </ToastContext.Provider>
    </DataContext.Provider>,
  );
  return { onPick, store };
}

describe('currículo × vaga no formulário', () => {
  it('mostra o percentual, a faixa, o que falta e sugere a versão que combina mais', async () => {
    const user = userEvent.setup();
    const { onPick } = renderPanel([node, java], 'node');

    expect(screen.getByText('18%')).toBeInTheDocument();
    expect(screen.getByText('aderência baixa')).toBeInTheDocument();
    expect(screen.getByText('Exigidos 25% · Desejáveis 0%')).toBeInTheDocument();
    const missing = screen.getByText('Falta').closest('.match-group') as HTMLElement;
    expect(
      within(missing)
        .getAllByRole('listitem')
        .map((li) => li.dataset.score),
    ).toEqual(['0', '0', '0', '0']);
    expect(within(missing).getByText('PostgreSQL')).toBeInTheDocument();
    const has = screen.getByText('Já tem').closest('.match-group') as HTMLElement;
    expect(within(has).getByText('Docker')).toBeInTheDocument();
    expect(screen.getByText(/Você já usou Java em algum projeto/)).toBeInTheDocument();
    expect(screen.getByText(/“Estágio Java” combina mais \(85%\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Usar esta' }));
    expect(onPick).toHaveBeenCalledWith('java');
  });

  it('sem versão escolhida, compara com a que mais combina e mostra o parcial', () => {
    renderPanel([node, java], '');
    expect(screen.getByText('85%')).toBeInTheDocument();
    expect(screen.getByText('aderência muito alta')).toBeInTheDocument();
    const partial = screen.getByText('Parcial').closest('.match-group') as HTMLElement;
    expect(within(partial).getByText('AWS')).toBeInTheDocument();
    expect(
      within(partial).getByText(
        /encontrado só em Competências \(“AWS”\); falta mostrar em Experiência ou Projetos/,
      ),
    ).toBeInTheDocument();
    const missing = screen.getByText('Falta').closest('.match-group') as HTMLElement;
    expect(within(missing).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(missing).getByText('Nada aqui.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usar esta' })).not.toBeInTheDocument();
  });

  it('lê sozinho o texto do arquivo que ainda não tem', async () => {
    const txt = makeResume('txt', 'Em texto');
    txt.mimeType = 'text/plain';
    const data = new TextEncoder().encode('Java e Docker').buffer;
    const { store } = renderPanel([txt], 'txt', vi.fn(), { txt: { data, mimeType: 'text/plain' } });
    expect(screen.getByRole('status')).toHaveTextContent('Lendo o texto');
    await vi.waitFor(() =>
      expect(store.resumes.update).toHaveBeenCalledWith('txt', { text: 'Java e Docker' }),
    );
  });

  it('se não der para ler (PDF escaneado), pede para colar', async () => {
    renderPanel([pdf], 'pdf');
    expect(
      await screen.findByRole('button', { name: 'Colar texto de “Só PDF”' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Não consegui ler o texto/)).toBeInTheDocument();
    expect(screen.queryByText('Copiar pedido para ajustar o currículo')).not.toBeInTheDocument();
  });
});
