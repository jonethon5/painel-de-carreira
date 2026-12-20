import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastContext } from '../../app/contexts';
import { CodeEditor } from './CodeEditor';

function setup(value = '') {
  const onSave = vi.fn();
  const view = render(
    <ToastContext.Provider value={() => undefined}>
      <CodeEditor
        label="Minha solução"
        value={value}
        onSave={onSave}
        fileName="Solucao.java"
        language="c-like"
      />
    </ToastContext.Provider>,
  );
  const area = screen.getByLabelText(/Minha solução/) as HTMLTextAreaElement;
  return { onSave, area, view };
}

describe('editor de código', () => {
  it('Tab recua, Enter mantém o recuo e abre linha entre chaves', async () => {
    const user = userEvent.setup();
    const { area } = setup();
    await user.click(area);
    await user.keyboard('if (x) {{}');
    await user.keyboard('{ArrowLeft}{Enter}');
    expect(area.value).toBe('if (x) {\n    \n}');
    await user.keyboard('return 1;{Enter}');
    expect(area.value).toBe('if (x) {\n    return 1;\n    \n}');
    await user.keyboard('{Tab}');
    expect(area.value).toBe('if (x) {\n    return 1;\n        \n}');
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(area.value).toBe('if (x) {\n    return 1;\n    \n}');
  });

  it('mostra números de linha e cores, e salva sozinho ao sair', async () => {
    const user = userEvent.setup();
    const { area, onSave, view } = setup('int a = 1;\n// fim');
    expect(view.container.querySelectorAll('.code-ln')).toHaveLength(2);
    expect(view.container.querySelector('.tk-keyword')).toHaveTextContent('int');
    expect(view.container.querySelector('.tk-comment')).toHaveTextContent('// fim');
    expect(screen.getByText('2 linhas')).toBeInTheDocument();

    await user.click(area);
    await user.keyboard('{End}x');
    act(() => area.blur());
    expect(onSave).toHaveBeenCalledWith('int a = 1;\n// fimx');
  });
});
