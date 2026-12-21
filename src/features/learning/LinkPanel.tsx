import { Plus, X } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { normalizeSearch as fold } from '../../domain/applications';

export interface LinkedItem {
  id: string;
  label: string;
  to: string;
}

interface LinkPanelProps {
  title: string;
  emptyText: string;
  linked: readonly LinkedItem[];
  /** O que dá para ligar (ainda não ligado). */
  options: readonly { id: string; label: string }[];
  onLink: (id: string) => void | Promise<void>;
  onUnlink: (id: string) => void | Promise<void>;
  /** Criar pelo nome quando não há um com o mesmo nome. Sem ela, só liga o que existe. */
  onCreate?: (name: string) => void | Promise<void>;
  placeholder: string;
  /** Texto do botão para criar, ex.: "Criar termo". */
  createLabel?: string;
  unlinkLabel: (label: string) => string;
  /** Algo a mais no cabeçalho, à direita do título. */
  headExtra?: ReactNode;
  max?: number;
}

/** Quantas sugestões aparecem de uma vez. */
const MAX_OPTIONS = 12;

/** Painel de ligações: links para o que está ligado, procurar para ligar ou criar pelo nome. */
export function LinkPanel({
  title,
  emptyText,
  linked,
  options,
  onLink,
  onUnlink,
  onCreate,
  placeholder,
  createLabel = 'Criar',
  unlinkLabel,
  headExtra,
  max = Infinity,
}: LinkPanelProps) {
  const id = useId();
  const [name, setName] = useState('');
  const query = fold(name);
  const linkedIds = new Set(linked.map((item) => item.id));
  const available = options.filter((o) => !linkedIds.has(o.id));
  const matches = available.filter((o) => !query || fold(o.label).includes(query));
  const exact = options.find((o) => fold(o.label) === query);
  const alreadyLinked = exact !== undefined && linkedIds.has(exact.id);
  const full = linked.length >= max;
  const canSubmit = Boolean(query) && !full && !alreadyLinked && (exact || onCreate);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    if (exact) await onLink(exact.id);
    else await onCreate?.(name.trim());
    setName('');
  };

  return (
    <section className="exercise-panel exercise-topics link-panel" aria-labelledby={`${id}-title`}>
      <div className="exercise-panel-head">
        <h2 id={`${id}-title`}>{title}</h2>
        {headExtra}
      </div>

      {linked.length === 0 ? (
        <p className="muted exercise-topics-empty">{emptyText}</p>
      ) : (
        <ul className="exercise-topic-chips">
          {linked.map((item) => (
            <li key={item.id} className="exercise-topic-chip">
              <Link to={item.to}>{item.label}</Link>
              <button
                type="button"
                aria-label={unlinkLabel(item.label)}
                title="Tirar"
                onClick={() => void onUnlink(item.id)}
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {(available.length > 0 || onCreate) && (
        <form className="exercise-topic-add" onSubmit={(e) => void submit(e)}>
          <label className="sr-only" htmlFor={`${id}-name`}>
            {placeholder}
          </label>
          <input
            id={`${id}-name`}
            className="input"
            placeholder={placeholder}
            value={name}
            maxLength={160}
            disabled={full}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!canSubmit}>
            <Plus size={14} aria-hidden />
            {alreadyLinked ? 'Já ligado' : exact || !onCreate ? 'Ligar' : createLabel}
          </button>
        </form>
      )}

      {matches.length > 0 && (
        <div className="exercise-topic-options" role="group" aria-label={`Sugestões: ${title}`}>
          {matches.slice(0, MAX_OPTIONS).map((option) => (
            <button
              key={option.id}
              type="button"
              className="chip-btn"
              disabled={full}
              onClick={() => {
                void onLink(option.id);
                setName('');
              }}
            >
              <Plus size={12} aria-hidden />
              {option.label}
            </button>
          ))}
          {matches.length > MAX_OPTIONS && (
            <span className="muted">+{matches.length - MAX_OPTIONS}: digite para filtrar</span>
          )}
        </div>
      )}
    </section>
  );
}
