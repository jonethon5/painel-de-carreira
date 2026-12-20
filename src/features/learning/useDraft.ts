import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_DELAY_MS = 900;

/**
 * Rascunho de um campo que salva sozinho: depois de uma pausa na digitação, ao sair do campo
 * (chame `flush`) e ao sair da tela.
 */
export function useDraft(
  value: string | undefined,
  onSave: (value: string | undefined) => void,
  delay = SAVE_DELAY_MS,
) {
  const [draft, setDraft] = useState(value ?? '');
  const saved = useRef(value ?? '');
  const latest = useRef(draft);
  const save = useRef(onSave);

  useEffect(() => {
    save.current = onSave;
    latest.current = draft;
  });

  const flush = useCallback(() => {
    const text = latest.current;
    if (text.trim() === saved.current.trim()) return;
    saved.current = text;
    save.current(text.trim() === '' ? undefined : text);
  }, []);

  useEffect(() => {
    if (draft.trim() === saved.current.trim()) return;
    const timer = window.setTimeout(flush, delay);
    return () => window.clearTimeout(timer);
  }, [draft, delay, flush]);

  // Saiu da tela no meio da digitação: salva o que ficou.
  useEffect(() => flush, [flush]);

  return { draft, setDraft, flush };
}
