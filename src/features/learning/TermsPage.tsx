import { BookA, GraduationCap, Plus, Search, Tags, Upload } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { FilterPill } from '../../components/FilterPill';
import { Pagination } from '../../components/Pagination';
import { Topbar } from '../../components/Topbar';
import { usePagination } from '../../components/usePagination';
import { studyLimitsOf } from '../../domain/dailyReview';
import { formatDayMonth } from '../../domain/dates';
import {
  areaOptions,
  filterTerms,
  TERM_STATE_LABELS,
  termState,
  type TermSort,
} from '../../domain/terms';
import type { Term } from '../../domain/types';
import { TermAreasPanel } from './TermAreasPanel';
import { TermImportPanel } from './TermImportPanel';
import { termPath } from './presentation';
import { useTermActions } from './useTermActions';

const SORT_LABELS: Record<TermSort, string> = { name: 'Nome (A–Z)', recent: 'Mais recentes' };

/** Glossário: o significado das palavras que aparecem no trabalho, em vagas e entrevistas. */
export function TermsPage() {
  const { terms, settings, ready } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const toast = useToast();
  const actions = useTermActions();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [sort, setSort] = useState<TermSort>('name');
  const [importing, setImporting] = useState(false);
  const [editingAreas, setEditingAreas] = useState(false);

  const options = useMemo(() => areaOptions(actions.areas, terms), [actions.areas, terms]);
  const visible = useMemo(
    () => filterTerms(terms, { query, areas, sort }),
    [terms, query, areas, sort],
  );
  const paged = usePagination(visible, JSON.stringify([query, areas, sort]));
  const pending = terms.filter((t) => termState(t) === 'pending').length;
  const perDay = studyLimitsOf(settings).newTermsPerDay;

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const { term, created } = await actions.createTerm(name);
    setName('');
    if (!created) toast(`“${term.name}” já existe: abrindo a ficha`);
    navigate(termPath(term.id));
  };

  const head = (
    <form className="term-new" onSubmit={(e) => void create(e)}>
      <Plus size={15} aria-hidden />
      <label className="sr-only" htmlFor="term-new">
        Novo termo
      </label>
      <input
        id="term-new"
        className="input"
        placeholder="Novo termo: digite o nome e aperte Enter"
        value={name}
        maxLength={120}
        autoComplete="off"
        onChange={(e) => setName(e.target.value)}
      />
    </form>
  );

  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          { label: 'Termos' },
        ]}
        actions={
          <button type="button" className="btn" onClick={() => setImporting(true)}>
            <Upload size={14} aria-hidden />
            <span className="hide-mobile">Importar lista</span>
            <span className="hide-desktop">Importar</span>
          </button>
        }
      />

      {ready && terms.length === 0 ? (
        <>
          <div className="term-new-bar">{head}</div>
          <EmptyState
            icon={<BookA size={32} strokeWidth={1.5} aria-hidden />}
            title="Seu glossário está vazio"
          >
            Guarde aqui as palavras que aparecem no trabalho, em vagas e entrevistas: trigger, race
            condition, MVC, idempotência… Só o nome é obrigatório; o resto você completa depois.
            Cada termo novo fica pendente e entra na revisão aos poucos ({perDay} por dia).
          </EmptyState>
        </>
      ) : (
        <>
          <div className="subbar">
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
                {pending > 0 && ` · ${pending} pendentes (${perDay} por dia)`}
              </span>
            </div>
          </div>

          <div className="term-new-bar">{head}</div>

          {visible.length === 0 ? (
            <p className="list-empty">Nenhum termo com esses filtros.</p>
          ) : (
            <div className="table-wrap">
              <table className="table terms-table">
                <thead>
                  <tr>
                    <th>Termo</th>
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
                      <td className="col-optional">
                        {term.area ?? <span className="muted">—</span>}
                      </td>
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
        </>
      )}

      <TermImportPanel open={importing} onClose={() => setImporting(false)} />
      <TermAreasPanel open={editingAreas} onClose={() => setEditingAreas(false)} />
    </>
  );
}

/** "Pendente", "Já sei" ou a data da próxima revisão. */
export function TermStateChip({ term, today }: { term: Term; today: string }) {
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
