import { ClipboardCopy } from 'lucide-react';
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { tokenizeLines, type CodeLanguage, type Token } from '../../domain/highlight';
import { useDraft } from './useDraft';

const INDENT = '    ';

interface CodeEditorProps {
  label: string;
  value: string | undefined;
  onSave: (value: string | undefined) => void;
  fileName: string;
  language: CodeLanguage;
  placeholder?: string;
  /** Altura mínima da área de código, em pixels (padrão: 340, a do exercício). */
  minHeight?: number;
  /** Mostra a dica de teclado embaixo (dois editores lado a lado mostram uma vez só). */
  showHint?: boolean;
  maxLength?: number;
}

/**
 * Editor de código com cara de VS Code (tema escuro, números de linha e cores de sintaxe).
 * É um textarea transparente por cima do código colorido: tudo que você digita é texto puro,
 * pronto para copiar para o editor de verdade. Salva sozinho.
 */
export function CodeEditor({
  label,
  value,
  onSave,
  fileName,
  language,
  placeholder,
  minHeight = 340,
  showHint = true,
  maxLength = 20000,
}: CodeEditorProps) {
  const toast = useToast();
  const id = useId();
  const { draft, setDraft, flush } = useDraft(value, onSave);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<[number, number] | null>(null);
  const escaped = useRef(false);
  const lines = useMemo(() => tokenizeLines(draft, language), [draft, language]);

  // Depois de uma edição pelo teclado (Tab, Enter), põe o cursor no lugar certo.
  useLayoutEffect(() => {
    if (!caret.current || !areaRef.current) return;
    areaRef.current.setSelectionRange(...caret.current);
    caret.current = null;
  }, [draft]);

  const replace = (start: number, end: number, text: string, cursor: [number, number]) => {
    setDraft(draft.slice(0, start) + text + draft.slice(end));
    caret.current = cursor;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart: start, selectionEnd: end } = event.currentTarget;
    if (event.key === 'Escape') {
      // Esc e depois Tab: sai do editor (o Tab volta a navegar).
      escaped.current = true;
      return;
    }
    if (event.key === 'Tab' && !escaped.current) {
      event.preventDefault();
      const lineStart = draft.lastIndexOf('\n', start - 1) + 1;
      if (event.shiftKey) {
        const lead = /^ {1,4}|^\t/.exec(draft.slice(lineStart))?.[0] ?? '';
        if (lead) {
          replace(lineStart, lineStart + lead.length, '', [
            Math.max(lineStart, start - lead.length),
            Math.max(lineStart, end - lead.length),
          ]);
        }
        return;
      }
      if (start !== end && draft.slice(start, end).includes('\n')) {
        // Várias linhas selecionadas: recua todas.
        const block = draft.slice(lineStart, end);
        const indented = block.replace(/^/gm, INDENT);
        replace(lineStart, end, indented, [start + INDENT.length, lineStart + indented.length]);
        return;
      }
      replace(start, end, INDENT, [start + INDENT.length, start + INDENT.length]);
      return;
    }
    escaped.current = false;
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const lineStart = draft.lastIndexOf('\n', start - 1) + 1;
      const current = draft.slice(lineStart, start);
      let indent = /^[ \t]*/.exec(current)?.[0] ?? '';
      const before = current.trimEnd().slice(-1);
      if ('{([:'.includes(before) && before !== '') indent += INDENT;
      // Entre { e } na mesma linha: abre uma linha no meio e fecha alinhado.
      if (before === '{' && /^[ \t]*\}/.test(draft.slice(end))) {
        const closing = indent.slice(INDENT.length);
        const text = `\n${indent}\n${closing}`;
        const pos = start + 1 + indent.length;
        replace(start, end, text, [pos, pos]);
        return;
      }
      const text = `\n${indent}`;
      replace(start, end, text, [start + text.length, start + text.length]);
    }
  };

  const copy = async () => {
    const ok = await copyToClipboard(draft);
    toast(ok ? 'Código copiado' : 'Não foi possível copiar');
  };

  return (
    <div className="code-editor" style={{ '--code-min': `${minHeight}px` } as CSSProperties}>
      <div className="code-editor-bar">
        <span className="code-editor-dots" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        <label className="code-editor-file" htmlFor={id}>
          {fileName}
          <span className="sr-only"> · {label}</span>
        </label>
        <span className="code-editor-info">
          {lines.length} {lines.length === 1 ? 'linha' : 'linhas'}
        </span>
        <button
          type="button"
          className="code-editor-copy"
          disabled={!draft.trim()}
          onClick={() => void copy()}
        >
          <ClipboardCopy size={13} aria-hidden />
          Copiar código
        </button>
      </div>
      <div className="code-editor-body">
        <pre className="code-editor-view" aria-hidden>
          <CodeLines lines={lines} />
        </pre>
        <textarea
          ref={areaRef}
          id={id}
          className="code-editor-input"
          value={draft}
          placeholder={placeholder}
          maxLength={maxLength}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={flush}
          onKeyDown={onKeyDown}
        />
      </div>
      {showHint && (
        <p className="code-editor-hint">
          Tab recua · Shift+Tab volta · Enter mantém o recuo · Esc e depois Tab sai do editor. Salva
          sozinho.
        </p>
      )}
    </div>
  );
}

/** Linhas numeradas com as cores de sintaxe. */
function CodeLines({ lines }: { lines: Token[][] }) {
  return lines.map((tokens, index) => (
    <div key={index} className="code-line">
      <span className="code-ln">{index + 1}</span>
      <span className="code-text">
        {tokens.map((token, i) =>
          token.kind === 'plain' ? (
            token.text
          ) : (
            <span key={i} className={`tk-${token.kind}`}>
              {token.text}
            </span>
          ),
        )}
        {'\u200b'}
      </span>
    </div>
  ));
}

/** O mesmo terminal, só para ler (na revisão): cores, números de linha e "Copiar código". */
export function CodeView({
  code,
  fileName,
  language,
  label,
}: {
  code: string;
  fileName: string;
  language: CodeLanguage;
  /** Nome para leitores de tela, ex.: "Exemplo em Java". */
  label?: string;
}) {
  const toast = useToast();
  const lines = useMemo(() => tokenizeLines(code, language), [code, language]);
  const copy = async () => {
    const ok = await copyToClipboard(code);
    toast(ok ? 'Código copiado' : 'Não foi possível copiar');
  };
  return (
    <figure className="code-editor code-view" aria-label={label ?? fileName}>
      <div className="code-editor-bar">
        <span className="code-editor-dots" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        <span className="code-editor-file">{fileName}</span>
        <button type="button" className="code-editor-copy" onClick={() => void copy()}>
          <ClipboardCopy size={13} aria-hidden />
          Copiar
        </button>
      </div>
      <pre className="code-editor-view">
        <code>
          <CodeLines lines={lines} />
        </code>
      </pre>
    </figure>
  );
}
