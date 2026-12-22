import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { StudyLink } from '../../domain/types';
import { SourcesEditor } from './SourcesEditor';

function Harness({ initial = [] }: { initial?: StudyLink[] }) {
  const [links, setLinks] = useState<StudyLink[]>(initial);
  return <SourcesEditor links={links} onChange={setLinks} />;
}

const names = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent?.split(' · ')[0]);

describe('Onde estudei: fontes', () => {
  it('colar o link escolhe o tipo, e sem nome vale o do tipo', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Link (opcional)'), 'https://youtu.be/abc');
    expect(screen.getByLabelText('Tipo de fonte')).toHaveValue('youtube');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByRole('link', { name: 'YouTube' })).toHaveAttribute(
      'href',
      'https://youtu.be/abc',
    );
  });

  it('o tipo escolhido na mão não muda ao colar o link', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(screen.getByLabelText('Tipo de fonte'), 'docs');
    await user.type(screen.getByLabelText('Link (opcional)'), 'https://chatgpt.com/c/1');
    expect(screen.getByLabelText('Tipo de fonte')).toHaveValue('docs');
  });

  it('só o texto colado já basta, como uma conversa com o Claude', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Texto colado (opcional)'), 'Resposta longa');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(names()).toEqual(['Claude']);
    expect(screen.getByText('Resposta longa')).toBeInTheDocument();
  });

  it('reordena e apaga, sem limite pequeno', async () => {
    const user = userEvent.setup();
    const initial: StudyLink[] = Array.from({ length: 12 }, (_, i) => ({
      id: `l${i}`,
      kind: 'article',
      label: `Fonte ${i}`,
    }));
    render(<Harness initial={initial} />);
    expect(names()).toHaveLength(12);
    expect(screen.getByRole('button', { name: 'Subir fonte: Fonte 0' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Subir fonte: Fonte 1' }));
    await user.click(screen.getByRole('button', { name: 'Descer fonte: Fonte 2' }));
    expect(names().slice(0, 4)).toEqual(['Fonte 1', 'Fonte 0', 'Fonte 3', 'Fonte 2']);

    await user.click(screen.getByRole('button', { name: 'Remover fonte: Fonte 0' }));
    expect(names()).toHaveLength(11);
    expect(names()).not.toContain('Fonte 0');

    await user.type(screen.getByLabelText('Nome da fonte'), 'Mais uma');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(names().at(-1)).toBe('Mais uma');
  });
});
