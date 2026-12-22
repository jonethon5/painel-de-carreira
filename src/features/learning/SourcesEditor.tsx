import { ArrowDown, ArrowUp, ExternalLink, Plus, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { LINK_KIND_LABELS, LINK_KINDS, type LinkKind } from '../../domain/enums';
import { studyLinkSchema } from '../../domain/schemas';
import { moveSource, sourceKindFromUrl } from '../../domain/topicSources';
import type { StudyLink } from '../../domain/types';
import { LINK_KIND_ICON } from './presentation';

/**
 * Fontes de estudo (YouTube, ChatGPT, Gemini, Claude, documentação…): tipo, nome, link e
 * texto colado, tudo opcional. Colar o link já escolhe o tipo; sem nome, vale o do tipo.
 * Dá para reordenar e apagar. Usado nos tópicos e nos termos.
 */
export function SourcesEditor({
  links,
  onChange,
}: {
  links: readonly StudyLink[];
  onChange: (links: StudyLink[]) => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<LinkKind>('claude');
  // Escolheu o tipo na mão: o link colado não troca mais.
  const [kindChosen, setKindChosen] = useState(false);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const add = (event: FormEvent) => {
    event.preventDefault();
    const result = studyLinkSchema.safeParse({
      id: crypto.randomUUID(),
      kind,
      label: label.trim() || LINK_KIND_LABELS[kind],
      url: url.trim() || undefined,
      text: text.trim() || undefined,
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Fonte inválida');
      return;
    }
    onChange([...links, result.data]);
    setLabel('');
    setUrl('');
    setText('');
    setError('');
    setKindChosen(false);
  };

  return (
    <>
      {links.length > 0 && (
        <ul className="link-list">
          {links.map((link, index) => {
            const Icon = LINK_KIND_ICON[link.kind];
            return (
              <li key={link.id}>
                <Icon size={15} aria-hidden />
                <span className="link-text">
                  {link.url ? (
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      <ExternalLink size={12} aria-hidden />
                    </a>
                  ) : (
                    link.label
                  )}
                  <span className="muted"> · {LINK_KIND_LABELS[link.kind]}</span>
                  {link.text && (
                    <details className="link-pasted">
                      <summary>Ver texto colado</summary>
                      <p className="prewrap">{link.text}</p>
                    </details>
                  )}
                </span>
                <span className="link-actions">
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label={`Subir fonte: ${link.label}`}
                    title="Subir"
                    disabled={index === 0}
                    onClick={() => onChange(moveSource(links, link.id, -1))}
                  >
                    <ArrowUp size={13} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label={`Descer fonte: ${link.label}`}
                    title="Descer"
                    disabled={index === links.length - 1}
                    onClick={() => onChange(moveSource(links, link.id, 1))}
                  >
                    <ArrowDown size={13} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label={`Remover fonte: ${link.label}`}
                    onClick={() => onChange(links.filter((l) => l.id !== link.id))}
                  >
                    <X size={14} aria-hidden />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <form className="inline-form" onSubmit={add}>
        <div className="inline-form-row">
          <select
            className="input"
            aria-label="Tipo de fonte"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as LinkKind);
              setKindChosen(true);
            }}
          >
            {LINK_KINDS.map((k) => (
              <option key={k} value={k}>
                {LINK_KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <input
            className="input"
            aria-label="Nome da fonte"
            placeholder={`Nome (opcional, ex.: ${LINK_KIND_LABELS[kind]})`}
            value={label}
            maxLength={200}
            onChange={(e) => setLabel(e.target.value)}
          />
          <input
            className="input"
            type="url"
            inputMode="url"
            aria-label="Link (opcional)"
            placeholder="https:// (opcional)"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              const detected = sourceKindFromUrl(e.target.value);
              if (detected && !kindChosen) setKind(detected);
            }}
          />
          <button
            type="submit"
            className="btn"
            disabled={!label.trim() && !url.trim() && !text.trim()}
          >
            <Plus size={14} aria-hidden />
            Adicionar
          </button>
        </div>
        <details className="link-paste-field">
          <summary>Colar um texto da fonte (opcional)</summary>
          <label className="sr-only" htmlFor={`${id}-text`}>
            Texto colado (opcional)
          </label>
          <textarea
            id={`${id}-text`}
            className="input"
            rows={4}
            maxLength={50000}
            placeholder="Trecho da conversa, resumo do vídeo…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </details>
        {error && <span className="field-error">{error}</span>}
      </form>
    </>
  );
}
