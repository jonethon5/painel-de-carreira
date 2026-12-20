import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmContext } from '../../app/contexts';
import type { EntityPatch, Topic } from '../../domain/types';
import { makeTopic } from '../../test/factories';
import { ExtraExercises } from './ExtraExercises';

function Harness({ confirm, copied }: { confirm: () => Promise<boolean>; copied: string[] }) {
  const [topic, setTopic] = useState<Topic>(() =>
    makeTopic({ title: 'for-each', exercise: 'Somar uma lista' }),
  );
  const save = (changes: EntityPatch<Topic>) => setTopic((t) => ({ ...t, ...changes }));
  return (
    <ConfirmContext.Provider value={confirm}>
      <ExtraExercises
        topic={topic}
        track={undefined}
        save={save}
        copyPrompt={(text) => copied.push(text)}
      />
      <output data-testid="count">{topic.exercises?.length ?? 0}</output>
    </ConfirmContext.Provider>
  );
}

describe('exercícios extras do tópico', () => {
  it('adiciona vários exercícios e remove um vazio sem perguntar', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn(() => Promise.resolve(true));
    render(<Harness confirm={confirm} copied={[]} />);

    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }));
    expect(screen.getByRole('heading', { name: 'Exercício 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Exercício 3' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remover exercício 3' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });

  it('pede confirmação para remover um exercício preenchido', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn(() => Promise.resolve(false));
    render(<Harness confirm={confirm} copied={[]} />);

    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }));
    await user.type(screen.getByLabelText('Enunciado'), 'Filtrar nomes');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Remover exercício 2' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });

  it('marca "Resolvi sem ajuda" e copia o pedido de outro exercício', async () => {
    const user = userEvent.setup();
    const copied: string[] = [];
    render(<Harness confirm={() => Promise.resolve(true)} copied={copied} />);

    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }));
    await user.type(screen.getByLabelText('Enunciado'), 'Contar pares');
    await user.tab();
    const solved = screen.getByRole('checkbox', { name: 'Resolvi sem ajuda' });
    await user.click(solved);
    expect(solved).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Copiar pedido de outro exercício' }));
    expect(copied[0]).toContain('1. Somar uma lista');
    expect(copied[0]).toContain('2. Contar pares');
  });
});
