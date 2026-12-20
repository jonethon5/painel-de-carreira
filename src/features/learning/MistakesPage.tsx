import { AlertTriangle, GraduationCap, Layers, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { Pagination } from '../../components/Pagination';
import { usePagination } from '../../components/usePagination';
import { EmptyState } from '../../components/EmptyState';
import { FilterPill } from '../../components/FilterPill';
import { Topbar } from '../../components/Topbar';
import { normalizeSearch } from '../../domain/applications';
import { formatFullDate } from '../../domain/dates';
import type { Mistake } from '../../domain/types';
import { MistakeForm } from './MistakeForm';
import { useLearningActions } from './useLearningActions';

type Editing = { mistake?: Mistake } | null;

/** Diário de erros: cada erro real com a causa. Erro seu fixa mais que exemplo pronto. */
export function MistakesPage() {
  const { mistakes, tracks, topics, ready } = useData();
  const actions = useLearningActions();
  const [query, setQuery] = useState('');
  const [trackIds, setTrackIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing>(null);

  const trackNames = useMemo(() => new Map(tracks.map((t) => [t.id, t.name])), [tracks]);
  const topicNames = useMemo(() => new Map(topics.map((t) => [t.id, t.title])), [topics]);
  const sortedTrackIds = [...tracks].sort((a, b) => a.order - b.order).map((t) => t.id);

  const visible = useMemo(() => {
    const q = normalizeSearch(query);
    return mistakes
      .filter((m) => trackIds.length === 0 || (m.trackId && trackIds.includes(m.trackId)))
      .filter(
        (m) =>
          !q ||
          normalizeSearch([m.title, m.cause, m.fix, m.code].filter(Boolean).join(' ')).includes(q),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [mistakes, query, trackIds]);
  const paged = usePagination(visible, JSON.stringify([query, trackIds]));

  const newButton = (
    <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
      <Plus size={15} aria-hidden />
      <span className="hide-mobile">Registrar erro</span>
      <span className="hide-desktop">Novo</span>
    </button>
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
          { label: 'Diário de erros' },
        ]}
        actions={newButton}
      />

      {ready && mistakes.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle size={32} strokeWidth={1.5} aria-hidden />}
          title="Nenhum erro anotado ainda"
          action={newButton}
        >
          Anote cada erro real e a causa: “char + char virou número”, “int estourou no fatorial”.
          Erro seu fixa mais que exemplo pronto.
        </EmptyState>
      ) : (
        <>
          <div className="subbar">
            <label className="filter-input">
              <Search size={13} aria-hidden />
              <span className="sr-only">Buscar no diário</span>
              <input
                type="search"
                placeholder="Buscar erro, causa, código…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {tracks.length > 0 && (
              <FilterPill
                name="Trilha"
                allLabel="Todas as trilhas"
                icon={<Layers size={13} aria-hidden />}
                options={sortedTrackIds}
                labels={Object.fromEntries(trackNames)}
                selected={trackIds}
                onChange={setTrackIds}
              />
            )}
            <div className="subbar-end">
              <span>
                {visible.length} {visible.length === 1 ? 'erro' : 'erros'}
              </span>
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="list-empty">Nenhum erro com esses filtros.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Erro</th>
                    <th className="col-optional">Trilha</th>
                    <th className="col-optional">Tópico</th>
                    <th>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((m) => (
                    <tr key={m.id} onClick={() => setEditing({ mistake: m })}>
                      <td className="cell-main">
                        <button
                          type="button"
                          className="sr-only"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing({ mistake: m });
                          }}
                        >
                          Abrir {m.title}
                        </button>
                        <div className="company">{m.title}</div>
                        {m.cause && <div className="role desc">{m.cause}</div>}
                      </td>
                      <td className="col-optional">
                        {m.trackId ? trackNames.get(m.trackId) : <span className="muted">—</span>}
                      </td>
                      <td className="col-optional" onClick={(e) => e.stopPropagation()}>
                        {m.topicId && topicNames.has(m.topicId) ? (
                          <Link to={`/aprendizado/topico/${m.topicId}`}>
                            {topicNames.get(m.topicId)}
                          </Link>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{formatFullDate(m.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination {...paged} onPage={paged.setPage} onSize={paged.setSize} noun="erros" />
            </div>
          )}
        </>
      )}

      <MistakeForm
        open={editing !== null}
        mistake={editing?.mistake}
        onClose={() => setEditing(null)}
        onSubmit={async (fields) => {
          await actions.saveMistake(editing?.mistake?.id, fields);
          setEditing(null);
        }}
        onDelete={
          editing?.mistake
            ? async () => {
                const m = editing.mistake;
                if (m && (await actions.removeMistake(m.id, m.title))) setEditing(null);
              }
            : undefined
        }
      />
    </>
  );
}
