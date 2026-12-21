import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmContext, DataContext, ToastContext, type DataState } from '../../app/contexts';
import type { ApplicationFields } from '../../domain/types';
import { makeApplication } from '../../test/factories';
import { ApplicationForm } from './ApplicationForm';

function renderForm(
  app = makeApplication({ company: 'Acme', status: 'interview' }),
  confirm = true,
) {
  const onSubmit = vi.fn<(fields: ApplicationFields) => Promise<void>>(() => Promise.resolve());
  const ask = vi.fn(() => Promise.resolve(confirm));
  render(
    <DataContext.Provider value={{ resumes: [], store: {} } as unknown as DataState}>
      <ToastContext.Provider value={vi.fn()}>
        <ConfirmContext.Provider value={ask}>
          <ApplicationForm
            open
            today="2026-12-19"
            application={app}
            onClose={vi.fn()}
            onSubmit={onSubmit}
          />
        </ConfirmContext.Provider>
      </ToastContext.Provider>
    </DataContext.Provider>,
  );
  return { onSubmit, ask };
}

describe('janela da candidatura: fases e contatos', () => {
  it('adiciona fase e contato, e salva dentro da candidatura', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    await user.click(screen.getByRole('button', { name: 'Adicionar fase' }));
    await user.type(screen.getByLabelText('Nome da fase'), 'Entrevista técnica');
    await user.type(screen.getByLabelText('Data'), '2026-12-23');
    await user.type(screen.getByLabelText('Hora'), '15:00');

    await user.click(screen.getByRole('button', { name: 'Adicionar contato' }));
    await user.type(screen.getByLabelText('Nome'), 'Carla Mendes');
    await user.type(screen.getByLabelText('E-mail'), 'carla@acme.example');
    await user.type(screen.getByLabelText('E-mail do processo'), 'vagas@acme.example');

    expect(screen.getByRole('link', { name: 'Escrever e-mail para Carla Mendes' })).toHaveAttribute(
      'href',
      'mailto:carla@acme.example',
    );
    expect(screen.getAllByText('Fase atual: 1 de 1').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const fields = onSubmit.mock.calls[0]?.[0];
    expect(fields?.processEmail).toBe('vagas@acme.example');
    expect(fields?.contacts).toEqual([
      expect.objectContaining({
        name: 'Carla Mendes',
        role: 'recruiter',
        email: 'carla@acme.example',
      }),
    ]);
    expect(fields?.phases).toEqual([
      expect.objectContaining({
        name: 'Entrevista técnica',
        status: 'pending',
        date: '2026-12-23',
        time: '15:00',
      }),
    ]);
    // A candidatura continua com o mesmo status.
    expect(fields?.status).toBe('interview');
  }, 20_000);

  it('reordena pelas setas e mostra a fase atual', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm(
      makeApplication({
        status: 'interview',
        phases: [
          { id: 'f1', name: 'Triagem do RH', status: 'done' },
          { id: 'f2', name: 'Teste técnico', status: 'pending' },
          { id: 'f3', name: 'Entrevista técnica', status: 'pending' },
        ],
      }),
    );
    expect(screen.getAllByText('Fase atual: 2 de 3').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Descer Teste técnico' }));
    await user.click(screen.getByRole('button', { name: 'Remover Triagem do RH' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit.mock.calls[0]?.[0].phases.map((p) => p.name)).toEqual([
      'Entrevista técnica',
      'Teste técnico',
    ]);
  });

  it('fase Reprovada pergunta antes de encerrar; sem confirmar, o status fica', async () => {
    const user = userEvent.setup();
    const app = makeApplication({
      status: 'interview',
      phases: [{ id: 'f1', name: 'Teste técnico', status: 'scheduled' }],
    });
    const { onSubmit, ask } = renderForm(app, false);

    await user.selectOptions(screen.getByLabelText('Status de Teste técnico'), 'rejected');
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Encerrar a candidatura?' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit.mock.calls[0]?.[0].status).toBe('interview');
  });

  it('confirmando, encerra com o motivo Recusado', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm(
      makeApplication({
        status: 'interview',
        phases: [{ id: 'f1', name: 'Teste técnico', status: 'scheduled' }],
      }),
    );
    await user.selectOptions(screen.getByLabelText('Status de Teste técnico'), 'rejected');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      status: 'closed',
      closeReason: 'rejected',
    });
  });

  it('Proposta concluída sugere ficar em Teste/Entrevista sem mudar sozinho', () => {
    renderForm(
      makeApplication({
        status: 'applied',
        phases: [
          { id: 'f1', name: 'Entrevista', status: 'done' },
          { id: 'f2', name: 'Proposta', status: 'approved' },
        ],
      }),
    );
    const note = screen
      .getAllByRole('status')
      .find((el) => el.textContent.includes('fica em Teste/Entrevista até você decidir'));
    if (!note) throw new Error('aviso da Proposta não apareceu');
    expect(within(note).getByRole('button', { name: 'Mover para Teste/Entrevista' })).toBeVisible();
    expect(screen.getByLabelText('Status')).toHaveValue('applied');
  });

  it('mostra o erro do campo dentro da fase', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Adicionar fase' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Dê um nome para a fase')).toBeVisible();
  });
});
