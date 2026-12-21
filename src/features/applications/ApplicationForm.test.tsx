import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmContext, DataContext, ToastContext, type DataState } from '../../app/contexts';
import type { Application, ApplicationFields } from '../../domain/types';
import { makeApplication } from '../../test/factories';
import { ApplicationForm } from './ApplicationForm';

function renderForm(
  app: Application | null = makeApplication({ company: 'Acme', status: 'interview' }),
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
            application={app ?? undefined}
            onClose={vi.fn()}
            onSubmit={onSubmit}
          />
        </ConfirmContext.Provider>
      </ToastContext.Provider>
    </DataContext.Provider>,
  );
  return { onSubmit, ask };
}

const tab = (name: RegExp) => screen.getByRole('tab', { name });
const saved = (onSubmit: ReturnType<typeof renderForm>['onSubmit']) => onSubmit.mock.calls[0]?.[0];

beforeEach(() => sessionStorage.clear());

describe('janela da candidatura: abas', () => {
  it('tem as quatro abas, com contadores de fases e contatos', () => {
    renderForm(
      makeApplication({
        phases: [
          { id: 'f1', name: 'Triagem do RH', status: 'done' },
          { id: 'f2', name: 'Teste técnico', status: 'pending' },
          { id: 'f3', name: 'Entrevista', status: 'pending' },
        ],
        contacts: [{ id: 'c1', name: 'Carla Mendes', role: 'recruiter' }],
      }),
    );
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Detalhes',
      'Currículo × vaga',
      'Fases1/3',
      'Contatos1',
    ]);
    expect(tab(/^Detalhes/)).toHaveAttribute('aria-selected', 'true');
  });

  it('as setas do teclado trocam de aba', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(tab(/^Detalhes/));
    await user.keyboard('{ArrowRight}');
    expect(tab(/^Currículo/)).toHaveAttribute('aria-selected', 'true');
    expect(tab(/^Currículo/)).toHaveFocus();
    await user.keyboard('{End}');
    expect(tab(/^Contatos/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(tab(/^Detalhes/)).toHaveAttribute('aria-selected', 'true');
  });

  it('trocar de aba não perde o que foi digitado, e Salvar grava todas as abas', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    await user.clear(screen.getByLabelText('Empresa'));
    await user.type(screen.getByLabelText('Empresa'), 'Nimbus');

    await user.click(tab(/^Currículo/));
    await user.type(screen.getByLabelText('Descrição da vaga'), 'Requisitos: Java');

    await user.click(tab(/^Contatos/));
    await user.type(screen.getByLabelText('E-mail do processo'), 'vagas@nimbus.example');

    await user.click(tab(/^Fases/));
    await user.click(screen.getByRole('button', { name: 'Adicionar fase' }));
    await user.type(screen.getByLabelText('Nome da fase'), 'Teste técnico');

    await user.click(tab(/^Detalhes/));
    expect(screen.getByLabelText('Empresa')).toHaveValue('Nimbus');
    await user.click(tab(/^Currículo/));
    expect(screen.getByLabelText('Descrição da vaga')).toHaveValue('Requisitos: Java');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(saved(onSubmit)).toMatchObject({
      company: 'Nimbus',
      jobDescription: 'Requisitos: Java',
      processEmail: 'vagas@nimbus.example',
      phases: [expect.objectContaining({ name: 'Teste técnico', status: 'pending' })],
    });
  }, 20_000);

  it('guarda a aba escolhida na sessão', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(tab(/^Fases/));
    expect(sessionStorage.getItem('painel:candidatura-aba')).toBe('fases');
  });

  it('nova candidatura abre em Detalhes mesmo com outra aba lembrada', () => {
    sessionStorage.setItem('painel:candidatura-aba', 'contatos');
    renderForm(null);
    expect(tab(/^Detalhes/)).toHaveAttribute('aria-selected', 'true');
  });

  it('editar abre na última aba usada', () => {
    sessionStorage.setItem('painel:candidatura-aba', 'contatos');
    renderForm();
    expect(tab(/^Contatos/)).toHaveAttribute('aria-selected', 'true');
  });

  it('ao salvar com erro em outra aba, mostra a aba do erro', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await user.click(tab(/^Contatos/));
    await user.type(screen.getByLabelText('E-mail do processo'), 'sem-arroba');
    await user.click(tab(/^Detalhes/));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(tab(/^Contatos/)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('E-mail inválido')).toBeVisible();
  });
});

describe('janela da candidatura: fases e contatos', () => {
  it('adiciona fase e contato, e salva dentro da candidatura', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();

    await user.click(tab(/^Fases/));
    await user.click(screen.getByRole('button', { name: 'Adicionar fase' }));
    await user.type(screen.getByLabelText('Nome da fase'), 'Entrevista técnica');
    await user.type(screen.getByLabelText('Data'), '2026-12-23');
    await user.type(screen.getByLabelText('Hora'), '15:00');
    expect(screen.getByText('Fase atual: 1 de 1')).toBeInTheDocument();

    await user.click(tab(/^Contatos/));
    await user.click(screen.getByRole('button', { name: 'Adicionar contato' }));
    await user.type(screen.getByLabelText('Nome'), 'Carla Mendes');
    await user.type(screen.getByLabelText('E-mail'), 'carla@acme.example');
    await user.type(screen.getByLabelText('E-mail do processo'), 'vagas@acme.example');
    await user.click(screen.getByRole('button', { name: 'Concluir' }));

    expect(screen.getByRole('link', { name: 'Escrever e-mail para Carla Mendes' })).toHaveAttribute(
      'href',
      'mailto:carla@acme.example',
    );
    expect(tab(/^Contatos/)).toHaveTextContent('Contatos1');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const fields = saved(onSubmit);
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

  it('só a fase atual abre; reordena pelas setas e remove', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm(
      makeApplication({
        status: 'interview',
        phases: [
          { id: 'f1', name: 'Triagem do RH', status: 'done', date: '2026-12-05' },
          { id: 'f2', name: 'Teste técnico', status: 'pending' },
          { id: 'f3', name: 'Entrevista técnica', status: 'pending' },
        ],
      }),
    );
    await user.click(tab(/^Fases/));
    expect(screen.getByText('Fase atual: 2 de 3')).toBeInTheDocument();
    const first = screen.getByRole('button', { name: /^1\. Triagem do RH/ });
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(first).toHaveTextContent('05/12');
    expect(screen.getByRole('button', { name: /^2\. Teste técnico/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Descer Teste técnico' }));
    await user.click(first);
    await user.click(screen.getByRole('button', { name: 'Remover Triagem do RH' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(saved(onSubmit)?.phases.map((p) => p.name)).toEqual([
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

    await user.click(tab(/^Fases/));
    await user.selectOptions(screen.getByLabelText('Status de Teste técnico'), 'rejected');
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Encerrar a candidatura?' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(saved(onSubmit)?.status).toBe('interview');
  });

  it('confirmando, encerra com o motivo Recusado', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm(
      makeApplication({
        status: 'interview',
        phases: [{ id: 'f1', name: 'Teste técnico', status: 'scheduled' }],
      }),
    );
    await user.click(tab(/^Fases/));
    await user.selectOptions(screen.getByLabelText('Status de Teste técnico'), 'rejected');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(saved(onSubmit)).toMatchObject({ status: 'closed', closeReason: 'rejected' });
  });

  it('Proposta concluída sugere ficar em Teste/Entrevista sem mudar sozinho', async () => {
    const user = userEvent.setup();
    renderForm(
      makeApplication({
        status: 'applied',
        phases: [
          { id: 'f1', name: 'Entrevista', status: 'done' },
          { id: 'f2', name: 'Proposta', status: 'approved' },
        ],
      }),
    );
    await user.click(tab(/^Fases/));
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
    await user.click(tab(/^Fases/));
    await user.click(screen.getByRole('button', { name: 'Adicionar fase' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Dê um nome para a fase')).toBeVisible();
  });
});
