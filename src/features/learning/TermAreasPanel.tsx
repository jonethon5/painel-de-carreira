import { ArrowDown, ArrowUp, Plus, RotateCcw, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useData, useToast } from '../../app/contexts';
import { Panel } from '../../components/Panel';
import { normalizeSearch as fold } from '../../domain/applications';
import { DEFAULT_TERM_AREAS } from '../../domain/terms';
import { useTermActions } from './useTermActions';

/** Quantas áreas a lista guarda. */
const MAX_AREAS = 60;

/** Editar a lista de áreas dos termos: renomear, tirar, mudar a ordem e criar. */
export function TermAreasPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <TermAreasContent onClose={onClose} />;
}

function TermAreasContent({ onClose }: { onClose: () => void }) {
  const { terms } = useData();
  const toast = useToast();
  const actions = useTermActions();
  const { areas } = actions;
  const [name, setName] = useState('');
  const exists = areas.some((a) => fold(a) === fold(name));
  const usage = (area: string) => terms.filter((t) => t.area && fold(t.area) === fold(area)).length;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const area = name.trim();
    if (!area || exists || areas.length >= MAX_AREAS) return;
    await actions.saveAreas([...areas, area]);
    setName('');
    toast(`Área “${area}” criada`);
  };

  const move = (index: number, direction: -1 | 1) => {
    const next = [...areas];
    const other = next[index + direction];
    const current = next[index];
    if (other === undefined || current === undefined) return;
    next[index + direction] = current;
    next[index] = other;
    void actions.saveAreas(next);
  };

  return (
    <Panel open title="Áreas dos termos" onClose={onClose}>
      <p className="muted">
        Renomear uma área muda também os termos que usam ela. Tirar da lista não apaga nada: os
        termos continuam com a área e ela segue aparecendo no filtro.
      </p>
      <ol className="term-area-list">
        {areas.map((area, index) => (
          <li key={area}>
            <AreaName area={area} taken={areas} onRename={(to) => actions.renameArea(area, to)} />
            <span className="muted term-area-count">{usage(area) || ''}</span>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label={`Subir ${area}`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp size={14} aria-hidden />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label={`Descer ${area}`}
              disabled={index === areas.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown size={14} aria-hidden />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label={`Tirar ${area} da lista`}
              onClick={() => void actions.saveAreas(areas.filter((a) => a !== area))}
            >
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <form className="term-area-add" onSubmit={(e) => void add(e)}>
        <input
          className="input"
          aria-label="Nova área"
          placeholder="Nova área"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!name.trim() || exists}>
          <Plus size={14} aria-hidden />
          {exists ? 'Já existe' : 'Criar área'}
        </button>
      </form>
      <button
        type="button"
        className="btn btn-ghost btn-start"
        onClick={() => {
          void actions.saveAreas([
            ...DEFAULT_TERM_AREAS,
            ...areas.filter((a) => !DEFAULT_TERM_AREAS.some((d) => fold(d) === fold(a))),
          ]);
          toast('Áreas iniciais de volta na lista');
        }}
      >
        <RotateCcw size={14} aria-hidden />
        Trazer de volta as áreas iniciais
      </button>
    </Panel>
  );
}

/** Nome editável: grava ao sair do campo ou com Enter. */
function AreaName({
  area,
  taken,
  onRename,
}: {
  area: string;
  taken: readonly string[];
  onRename: (to: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(area);
  const commit = () => {
    const name = draft.trim();
    const clash = taken.some((a) => a !== area && fold(a) === fold(name));
    if (!name || clash || name === area) setDraft(area);
    else void onRename(name);
  };
  return (
    <input
      className="input"
      aria-label={`Nome da área ${area}`}
      value={draft}
      maxLength={40}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
