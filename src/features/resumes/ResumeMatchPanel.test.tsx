import { render, screen } from '@testing-library/react';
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

const job = 'Requisitos: Java, Spring Boot, PostgreSQL e Docker. Diferencial: AWS.';
const node = makeResume('node', 'Back-end Node', 'Node.js, TypeScript, Docker, Git.');
const java = makeResume('java', 'Estágio Java', 'Java, Spring Boot, PostgreSQL, Docker.');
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
  it('mostra a nota, o que falta e sugere a versão que combina mais', async () => {
    const user = userEvent.setup();
    const { onPick } = renderPanel([node, java], 'node');

    expect(screen.getByText('17%')).toBeInTheDocument();
    expect(screen.getByText('1 de 6 itens da vaga')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL')).toBeInTheDocument();
    expect(screen.getByText(/“Estágio Java” combina mais \(83%\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Usar esta' }));
    expect(onPick).toHaveBeenCalledWith('java');
  });

  it('sem versão escolhida, compara com a que mais combina', () => {
    renderPanel([node, java], '');
    expect(screen.getByText('83%')).toBeInTheDocument();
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
