import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataContext, ToastContext, type DataState } from '../../app/contexts';
import { emptyLayout } from '../../domain/atsLayout';
import type { Application, Resume } from '../../domain/types';
import { readAtsDocument } from './atsDocument';
import { ResumeAtsPage } from './ResumeAtsPage';

vi.mock('./atsDocument', () => ({ readAtsDocument: vi.fn() }));
vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

const TEXT = `Ana Lima
Rio de Janeiro - RJ | ana@exemplo.com | (21) 98888-7777
Competências
Node.js, Docker
Experiência Profissional
Desenvolvedora — Empresa | Fev/2025 – Atual
- Desenvolvi uma API em Node.js e subi com Docker para 2 mil usuários.`;

const resume: Resume = {
  id: 'r1',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  name: 'Back-end Node',
  fileName: 'Ana-Lima-Curriculo.pdf',
  mimeType: 'application/pdf',
  size: 100,
};

const job = {
  id: 'a1',
  company: 'Acme',
  role: 'Back-end Júnior',
  jobDescription: 'Requisitos:\n- Node.js\n- React',
} as Application;

function renderPage(saved?: Resume['ats']) {
  const current = { ...resume, ats: saved };
  const store = {
    resumes: {
      get: vi.fn(() => Promise.resolve(current)),
      getFile: vi.fn(() =>
        Promise.resolve({ data: new ArrayBuffer(8), mimeType: 'application/pdf' }),
      ),
      update: vi.fn(() => Promise.resolve(current)),
    },
  };
  const toast = vi.fn();
  render(
    <DataContext.Provider
      value={
        { resumes: [current], applications: [job], store, ready: true } as unknown as DataState
      }
    >
      <ToastContext.Provider value={toast}>
        <MemoryRouter initialEntries={['/curriculos/r1/ats']}>
          <Routes>
            <Route path="/curriculos/:resumeId/ats" element={<ResumeAtsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastContext.Provider>
    </DataContext.Provider>,
  );
  return { store, toast };
}

describe('scanner de ATS na tela', () => {
  beforeEach(() => {
    vi.mocked(readAtsDocument).mockResolvedValue({
      fileName: resume.fileName,
      text: TEXT,
      layout: { ...emptyLayout('pdf'), pages: 1, bodyFontPt: 10.5, minFontPt: 10.5 },
    });
  });

  it('lê o arquivo, mostra nota, grupos, correções e critérios e guarda o resultado', async () => {
    const { store } = renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Lendo o arquivo');

    const score = await screen.findByRole('region', { name: 'Pontuação de ATS' });
    expect(within(score).getByText('Extração do texto')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Correções rápidas' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Seções padrão' })).toBeInTheDocument();
    expect(screen.getByText(/Não encontrei: Resumo, Formação, Idiomas/)).toBeInTheDocument();

    await vi.waitFor(() => expect(store.resumes.update).toHaveBeenCalledTimes(1));
    const [, patch] = store.resumes.update.mock.calls[0] as unknown as [string, Resume];
    expect(patch.ats?.pontuacao).toBeGreaterThan(0);
    expect(JSON.stringify(patch)).not.toMatch(/ana@exemplo|98888/);
  });

  it('não regrava quando o resultado é o mesmo', async () => {
    const first = renderPage();
    await vi.waitFor(() => expect(first.store.resumes.update).toHaveBeenCalled());
    const [, patch] = first.store.resumes.update.mock.calls[0] as unknown as [string, Resume];
    document.body.innerHTML = '';

    const second = renderPage(patch.ats);
    await screen.findByRole('region', { name: 'Pontuação de ATS' });
    await new Promise((r) => setTimeout(r, 20));
    expect(second.store.resumes.update).not.toHaveBeenCalled();
  });

  it('visão do robô: seções marcadas e sem e-mail e telefone', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Visão do robô' }));
    const view = screen.getByRole('list', { name: 'Texto como o ATS lê' });
    expect(view).toHaveTextContent('Rio de Janeiro - RJ | [e-mail] | [telefone]');
    expect(within(view).getByText('Experiência')).toHaveClass('ats-robot-tag');
  });

  it('compara com uma vaga sem mudar a nota e copia o JSON', async () => {
    const user = userEvent.setup();
    const { toast } = renderPage();
    const score = await screen.findByRole('region', { name: 'Pontuação de ATS' });
    const before = score.textContent;

    await user.selectOptions(screen.getByRole('combobox', { name: /não muda a nota/ }), 'a1');
    expect(screen.getByText(/Não encontradas no currículo: React/)).toBeInTheDocument();
    expect(score.textContent).toBe(before);

    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: write },
      configurable: true,
    });
    await user.click(screen.getByRole('button', { name: 'Copiar análise (JSON)' }));
    expect(toast).toHaveBeenCalledWith('Análise copiada em JSON');
    const json = JSON.parse((write.mock.calls[0] as unknown as [string])[0]) as {
      vaga: { naoEncontradas: string[] };
    };
    expect(json.vaga.naoEncontradas).toEqual(['React']);
  });

  it('arquivo sem texto: avisa que o robô vê o currículo em branco', async () => {
    vi.mocked(readAtsDocument).mockResolvedValue({
      fileName: resume.fileName,
      text: '',
      layout: { ...emptyLayout('pdf'), pages: 1, images: 1 },
    });
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText(/Não há texto selecionável/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Visão do robô' }));
    expect(screen.getByText(/o currículo está em branco/)).toBeInTheDocument();
  });
});
