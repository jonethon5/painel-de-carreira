import { BookA, Layers, Plus, Search, Tags, Upload } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { FilterPill } from '../../components/FilterPill';
import { Pagination } from '../../components/Pagination';
import { usePagination } from '../../components/usePagination';
import { studyLimitsOf } from '../../domain/dailyReview';
import { formatDayMonth } from '../../domain/dates';
import {
  areaOptions,
  filterTerms,
  NO_TRACK,
  TERM_STATE_LABELS,
  termState,
  type TermSort,
} from '../../domain/terms';
import type { Term, Track } from '../../domain/types';
import { TermAreasPanel } from './TermAreasPanel';
import { TermImportPanel } from './TermImportPanel';
import { termPath } from './presentation';
import { useTermActions } from './useTermActions';

const SORT_LABELS: Record<TermSort, string> = { name: 'Nome (A–Z)', recent: 'Mais recentes' };

/**
 * Lista de termos com busca, filtros, criação rápida e importação. Sem `track`, é o glossário
 * inteiro (com filtro e coluna "Trilha"); com `track`, só os termos daquela trilha, e o que for
 * criado ou importado ali já entra nela.
 */
export function TermList({ track }: { track?: Track }) {
  const { terms: all, tracks, settings, ready } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const toast = useToast();
  const actions = useTermActions();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [trackFilter, setTrackFilter] = useState<string[]>([]);
  const [sort, setSort] = useState<TermSort>('name');
  const [importing, setImporting] = useState(false);
  const [editingAreas, setEditingAreas] = useState(false);

  const terms = useMemo(
    () => (track ? all.filter((t) => t.trackId === track.id) : all),
    [all, track],
  );
  const options = useMemo(() => areaOptions(actions.areas, terms), [actions.areas, terms]);
  const trackNames = useMemo(() => new Map(tracks.map((t) => [t.id, t.name])), [tracks]);
  const trackOptions = [...tracks.map((t) => t.id), NO_TRACK];
  const trackLabels = {
    ...Object.fromEntries(tracks.map((t) => [t.id, t.name])),
    [NO_TRACK]: 'Sem trilha (geral)',
  };
  const visible = useMemo(
    () => filterTerms(terms, { query, areas, tracks: track ? undefined : trackFilter, sort }),
    [terms, query, areas, trackFilter, sort, track],
  );
  const paged = usePagination(visible, JSON.stringify([query, areas, trackFilter, sort]));
  const pending = terms.filter((t) => termState(t) === 'pending').length;
  const perDay = studyLimitsOf(settings).newTermsPerDay;
  const inputId = track ? `term-new-${track.id}` : 'term-new';

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const { term, created } = await actions.createTerm(name, { trackId: track?.id });
    setName('');
    if (!created) toast(`“${term.name}” já existe: abrindo a ficha`);
    navigate(termPath(term.id));
  };

  const newForm = (
    <form className="term-new" onSubmit={(e) => void create(e)}>
      <Plus size={15} aria-hidden />
      <label className="sr-only" htmlFor={inputId}>
        Novo termo
      </label>
      <input
        id={inputId}
        className="input"
        placeholder={
          track
            ? `Nome do novo termo de ${track.name} (ex.: Interface)`
            : 'Nome do novo termo (ex.: Idempotência)'
        }
        value={name}
        maxLength={120}
        autoComplete="off"
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="btn" disabled={!name.trim()}>
        Adicionar
      </button>
    </form>
  );

  const importButton = (
    <button type="button" className="btn" onClick={() => setImporting(true)}>
      <Upload size={14} aria-hidden />
      <span className="hide-mobile">Importar lista</span>
      <span className="hide-desktop">Importar</span>
    </button>
  );

  const panels = (
    <>
      <TermImportPanel open={importing} trackId={track?.id} onClose={() => setImporting(false)} />
      <TermAreasPanel open={editingAreas} onClose={() => setEditingAreas(false)} />
    </>
  );

  if (ready && terms.length === 0) {
    return (
      <div className={track ? 'term-list term-list-track' : 'term-list'}>
        <div className="term-new-bar">
          {newForm}
          {importButton}
        </div>
        {track ? (
          <p className="muted term-list-empty">
            Nenhum termo de {track.name} ainda. Guarde aqui o vocabulário que muda de uma linguagem
            para outra (ex.: interface, record, stream). Termos gerais, como idempotência ou MVC,
            ficam no <Link to="/aprendizado/termos">glossário</Link> sem trilha.
          </p>
        ) : (
          <EmptyState
            icon={<BookA size={32} strokeWidth={1.5} aria-hidden />}
            title="Seu glossário está vazio"
          >
            Guarde aqui as palavras que aparecem no trabalho, em vagas e entrevistas: trigger, race
            condition, MVC, idempotência… Só o nome é obrigatório; o resto você completa depois.
            Cada termo novo fica pendente e entra na revisão aos poucos ({perDay} por dia).
          </EmptyState>
        )}
        {panels}
      </div>
    );
  }

  return (
    <div className={track ? 'term-list term-list-track' : 'term-list'}>
      <div className={track ? 'term-toolbar' : 'subbar'}>
        <label className="filter-input">
          <Search size={13} aria-hidden />
          <span className="sr-only">Buscar termos</span>
          <input
            type="search"
            placeholder="Buscar nome, sigla ou texto…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {!track && (
          <FilterPill
            name="Trilha"
            allLabel="Todas as trilhas"
            icon={<Layers size={13} aria-hidden />}
            options={trackOptions}
            labels={trackLabels}
            selected={trackFilter}
            onChange={setTrackFilter}
          />
        )}
        <FilterPill
          name="Área"
          allLabel="Todas as áreas"
          icon={<Tags size={13} aria-hidden />}
          options={options}
          labels={Object.fromEntries(options.map((a) => [a, a]))}
          selected={areas}
          onChange={setAreas}
        />
        <label className="term-sort">
          <span className="sr-only">Ordenar</span>
          <select
            className="input"
            value={sort}
            onChange={(e) => setSort(e.target.value as TermSort)}
          >
            {(Object.keys(SORT_LABELS) as TermSort[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-ghost" onClick={() => setEditingAreas(true)}>
          Editar áreas
        </button>
        <div className="subbar-end">
          <span>
            {visible.length} {visible.length === 1 ? 'termo' : 'termos'}
            {pending > 0 &&
              ` · ${pending} ${pending === 1 ? 'pendente' : 'pendentes'} (${perDay} por dia)`}
          </span>
        </div>
      </div>

      <div className="term-new-bar">
        {newForm}
        {importButton}
      </div>

      {visible.length === 0 ? (
        <p className="list-empty">Nenhum termo com esses filtros.</p>
      ) : (
        <div className="table-wrap">
          <table className="table terms-table">
            <thead>
              <tr>
                <th>Termo</th>
                {!track && <th className="col-optional">Trilha</th>}
                <th className="col-optional">Área</th>
                <th>Revisão</th>
              </tr>
            </thead>
            <tbody>
              {paged.items.map((term) => (
                <tr key={term.id} onClick={() => navigate(termPath(term.id))}>
                  <td className="cell-main">
                    <button
                      type="button"
                      className="sr-only"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(termPath(term.id));
                      }}
                    >
                      Abrir {term.name}
                    </button>
                    <div className="company">
                      {term.name}
                      {term.acronym && <span className="term-acronym">{term.acronym}</span>}
                    </div>
                    {term.meaning && <div className="role desc">{term.meaning}</div>}
                  </td>
                  {!track && (
                    <td className="col-optional">
                      {(term.trackId && trackNames.get(term.trackId)) ?? (
                        <span className="muted">Geral</span>
                      )}
                    </td>
                  )}
                  <td className="col-optional">{term.area ?? <span className="muted">—</span>}</td>
                  <td>
                    <TermStateChip term={term} today={today} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination {...paged} onPage={paged.setPage} onSize={paged.setSize} noun="termos" />
        </div>
      )}
      {panels}
    </div>
  );
}

/** "Pendente", "Já sei" ou a data da próxima revisão. */
function TermStateChip({ term, today }: { term: Term; today: string }) {
  const state = termState(term);
  if (state === 'review' && term.reviewDue) {
    const due = term.reviewDue <= today;
    return (
      <span className={`chip${due ? ' chip-warning' : ''}`}>
        {due ? 'Revisar hoje' : `Revisar ${formatDayMonth(term.reviewDue)}`}
      </span>
    );
  }
  return (
    <span className={`chip${state === 'known' ? ' chip-success' : ''}`}>
      {TERM_STATE_LABELS[state]}
    </span>
  );
}
