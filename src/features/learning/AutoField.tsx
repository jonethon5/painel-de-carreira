import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FieldShell } from '../../components/fields';

interface AutoFieldProps {
  label: string;
  value: string | undefined;
  /** Chamado com o texto novo depois de uma pausa na digitação ou ao sair do campo. */
  onSave: (value: string | undefined) => void;
  placeholder?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
  /** Campo de código: fonte monoespaçada e Tab insere espaços. */
  code?: boolean;
  /** Uma linha só. */
  single?: boolean;
  id?: string;
}

const SAVE_DELAY_MS = 900;

/**
 * Campo de texto do caderno: salva sozinho, sem botão.
 * Guarda o rascunho localmente e grava depois de uma pausa ou ao sair do campo.
 */
export function AutoField({
  label,
  value,
  onSave,
  placeholder,
  hint,
  rows = 3,
  maxLength = 5000,
  code = false,
  single = false,
}: AutoFieldProps) {
  const [draft, setDraft] = useState(value ?? '');
  const saved = useRef(value ?? '');
  const save = useRef(onSave);

  useEffect(() => {
    save.current = onSave;
  }, [onSave]);

  const commit = (text: string) => {
    if (text.trim() === saved.current.trim()) return;
    saved.current = text;
    save.current(text.trim() === '' ? undefined : text);
  };

  // Salva depois de uma pausa na digitação.
  useEffect(() => {
    if (draft.trim() === saved.current.trim()) return;
    const timer = window.setTimeout(() => commit(draft), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  });

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!code || event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    const area = event.currentTarget;
    const { selectionStart, selectionEnd } = area;
    const next = `${draft.slice(0, selectionStart)}    ${draft.slice(selectionEnd)}`;
    setDraft(next);
    requestAnimationFrame(() => {
      area.selectionStart = area.selectionEnd = selectionStart + 4;
    });
  };

  return (
    <FieldShell label={label} hint={hint}>
      {(a11y) =>
        single ? (
          <input
            className="input"
            value={draft}
            placeholder={placeholder}
            maxLength={maxLength}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit(draft)}
            {...a11y}
          />
        ) : (
          <textarea
            className={`input${code ? ' code-input' : ''}`}
            value={draft}
            rows={rows}
            placeholder={placeholder}
            maxLength={maxLength}
            spellCheck={!code}
            autoCapitalize={code ? 'off' : undefined}
            autoCorrect={code ? 'off' : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit(draft)}
            onKeyDown={onKeyDown}
            {...a11y}
          />
        )
      }
    </FieldShell>
  );
}
