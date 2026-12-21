import { useId, useState } from 'react';
import { useData } from '../../app/contexts';
import { Panel } from '../../components/Panel';
import { areaOptions, parseTermList, type TermImportRow } from '../../domain/terms';
import { useTermActions } from './useTermActions';

const STATUS_LABELS: Record<TermImportRow['status'], string> = {
  new: 'Novo',
  exists: 'Já existe',
  repeated: 'Repetido na lista',
  invalid: 'Inválido',
};

const EXAMPLE = `Idempotência | Backend | Repetir a operação dá o mesmo resultado | Tentar de novo sem duplicar | PUT /pedidos/42
Kanban | Metodologia | Quadro com o fluxo das tarefas | Ver o que está parado`;

interface Props {
  open: boolean;
  /** Trilha inicial dos termos (aba Termos da trilha). Sem ela, gerais. */
  trackId?: string;
  onClose: () => void;
}

/** Importar vários termos de uma vez: colar, ver a prévia e confirmar. */
export function TermImportPanel({ open, trackId, onClose }: Props) {
  if (!open) return null;
  return <TermImportContent initialTrack={trackId} onClose={onClose} />;
}

function TermImportContent({
  initialTrack,
  onClose,
}: {
  initialTrack: string | undefined;
  onClose: () => void;
}) {
  const { terms, tracks } = useData();
  const actions = useTermActions();
  const id = useId();
  const [trackId, setTrackId] = useState(initialTrack);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<TermImportRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fresh = rows?.filter((row) => row.status === 'new') ?? [];

  const preview = () => {
    const result = parseTermList(text, terms, areaOptions(actions.areas, terms), trackId);
    if (!result.ok) {
      setError(result.error);
      setRows(null);
      return;
    }
    setError('');
    setRows(result.rows);
  };

  const confirm = async () => {
    if (fresh.length === 0) return;
    setBusy(true);
    try {
      await actions.importDrafts(
        fresh.map((row) => row.draft),
        trackId,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      open
      wide
      title="Importar lista de termos"
      onClose={onClose}
      primary={
        rows
          ? {
              label: fresh.length === 1 ? 'Importar 1 termo' : `Importar ${fresh.length} termos`,
              onClick: () => void confirm(),
              disabled: busy || fresh.length === 0,
            }
          : { label: 'Ver prévia', onClick: preview, disabled: !text.trim() }
      }
    >
      <div className="term-import">
        <p className="muted">
          Uma linha por termo:{' '}
          <code>Termo | Área | O que é | Para que serve | Exemplo | Onde usei ou vi</code>. Só o
          termo é obrigatório; escreva <code>\n</code> para quebrar linha. Também aceita JSON, ex.:{' '}
          <code>
            [{'{'}&quot;termo&quot;: &quot;MVC&quot;, &quot;area&quot;: &quot;Arquitetura&quot;{'}'}
            ]
          </code>
          . Os termos entram como pendentes e os que já existem com o mesmo nome (na mesma trilha)
          ficam de fora.
        </p>
        <label className="field" htmlFor={`${id}-track`}>
          <span className="field-label">Trilha dos termos</span>
          <select
            id={`${id}-track`}
            className="input"
            value={trackId ?? ''}
            onChange={(e) => {
              setTrackId(e.target.value || undefined);
              setRows(null);
            }}
          >
            <option value="">Nenhuma (termos gerais)</option>
            {tracks.map((track) => (
              <option key={track.id} value={track.id}>
                {track.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field" htmlFor={`${id}-text`}>
          <span className="field-label">Lista</span>
          <textarea
            id={`${id}-text`}
            className="input code-input"
            rows={10}
            value={text}
            placeholder={EXAMPLE}
            onChange={(e) => {
              setText(e.target.value);
              setRows(null);
            }}
          />
        </label>
        {error && <p className="field-error">{error}</p>}
        {rows && (
          <>
            <p className="term-import-summary" aria-live="polite">
              {fresh.length === 1 ? '1 termo novo' : `${fresh.length} termos novos`}
              {rows.length > fresh.length &&
                ` · ${rows.length - fresh.length} ${rows.length - fresh.length === 1 ? 'ignorado' : 'ignorados'}`}
            </p>
            <div className="table-wrap">
              <table className="table term-import-table">
                <thead>
                  <tr>
                    <th>Linha</th>
                    <th>Termo</th>
                    <th>Área</th>
                    <th>O que é</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.line} data-status={row.status}>
                      <td className="muted">{row.line}</td>
                      <td>{row.draft.name || <span className="muted">—</span>}</td>
                      <td>{row.draft.area ?? <span className="muted">—</span>}</td>
                      <td className="term-import-meaning">
                        {row.draft.meaning ?? <span className="muted">—</span>}
                      </td>
                      <td>
                        <span className={`chip${row.status === 'new' ? ' chip-success' : ''}`}>
                          {STATUS_LABELS[row.status]}
                        </span>
                        {row.reason && <span className="muted"> {row.reason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
