import { useMemo, useState } from 'react';
import { APPLICATION_SOURCE_LABELS, APPLICATION_TYPE_LABELS } from '../../domain/enums';
import { resultsBy, type ResultDimension } from '../../domain/insights';
import type { Application, Resume } from '../../domain/types';

const DIMENSIONS: { value: ResultDimension; label: string; column: string }[] = [
  { value: 'source', label: 'Plataforma', column: 'Plataforma' },
  { value: 'resume', label: 'Currículo', column: 'Currículo' },
  { value: 'type', label: 'Tipo de vaga', column: 'Tipo' },
];

interface ResultsCardProps {
  /** Todas as candidaturas. */
  applications: Application[];
  /** As do período escolhido no topo. */
  inPeriod: Application[];
  /** Nome do período ("Últimos 7 dias"). */
  periodName: string;
  resumes: Resume[];
}

/**
 * O que dá resultado: por plataforma, currículo ou tipo de vaga,
 * quantas você enviou e quantas viraram entrevista, recusa ou silêncio.
 */
export function ResultsCard({ applications, inPeriod, periodName, resumes }: ResultsCardProps) {
  const [dimension, setDimension] = useState<ResultDimension>('source');
  // Resposta de vaga demora semanas: por padrão, conta desde o início.
  const [onlyPeriod, setOnlyPeriod] = useState(false);
  const source = onlyPeriod ? inPeriod : applications;
  const rows = useMemo(() => resultsBy(source, dimension), [source, dimension]);
  const resumeNames = useMemo(() => new Map(resumes.map((r) => [r.id, r.name])), [resumes]);
  const totalSent = rows.reduce((sum, r) => sum + r.sent, 0);
  const bestRate = Math.max(0, ...rows.filter((r) => r.sent >= 3).map((r) => r.rate));

  const label = (key: string): string => {
    if (dimension === 'source')
      return APPLICATION_SOURCE_LABELS[key as keyof typeof APPLICATION_SOURCE_LABELS];
    if (dimension === 'type')
      return APPLICATION_TYPE_LABELS[key as keyof typeof APPLICATION_TYPE_LABELS];
    return key === '' ? 'Sem currículo' : (resumeNames.get(key) ?? 'Currículo excluído');
  };

  const column = DIMENSIONS.find((d) => d.value === dimension)?.column ?? '';

  return (
    <section className="dash-card">
      <h2 className="dash-card-title">
        O que dá resultado
        <span className="toggle" role="group" aria-label="Agrupar por">
          {DIMENSIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              aria-pressed={dimension === d.value}
              onClick={() => setDimension(d.value)}
            >
              {d.label}
            </button>
          ))}
        </span>
      </h2>

      <div className="results-scope">
        <span className="toggle" role="group" aria-label="Quais candidaturas contar">
          <button type="button" aria-pressed={!onlyPeriod} onClick={() => setOnlyPeriod(false)}>
            Desde o início
          </button>
          <button type="button" aria-pressed={onlyPeriod} onClick={() => setOnlyPeriod(true)}>
            {periodName}
          </button>
        </span>
        {totalSent > 0 && (
          <span className="muted">
            {totalSent} {totalSent === 1 ? 'enviada' : 'enviadas'}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="muted">
          {onlyPeriod
            ? 'Nenhuma candidatura enviada neste período.'
            : 'Envie candidaturas para ver onde você tem mais retorno.'}
        </p>
      ) : (
        <div className="results-wrap">
          <table className="results-table">
            <thead>
              <tr>
                <th scope="col">{column}</th>
                <th scope="col">Enviadas</th>
                <th scope="col" title="Chegaram a teste ou entrevista">
                  Positivas
                </th>
                <th scope="col" title="Recusa, exige experiência ou formação">
                  Negativas
                </th>
                <th scope="col">Sem resposta</th>
                <th scope="col" title="Enviadas que ainda não tiveram resposta">
                  Aguardando
                </th>
                <th scope="col" title="Enviadas que chegaram a teste ou entrevista">
                  Taxa
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{label(row.key)}</th>
                  <td>
                    <span className="share">
                      <span className="share-bar" aria-hidden>
                        <span style={{ width: `${(row.sent / totalSent) * 100}%` }} />
                      </span>
                      {row.sent}
                      <span className="muted">{Math.round((row.sent / totalSent) * 100)}%</span>
                    </span>
                  </td>
                  <td className={row.positive > 0 ? 'is-positive' : 'is-zero'}>{row.positive}</td>
                  <td className={row.negative > 0 ? 'is-negative' : 'is-zero'}>{row.negative}</td>
                  <td className={row.noResponse > 0 ? undefined : 'is-zero'}>{row.noResponse}</td>
                  <td className={row.waiting > 0 ? undefined : 'is-zero'}>{row.waiting}</td>
                  <td>
                    <strong>{row.rate}%</strong>
                    {row.sent >= 3 && row.rate === bestRate && bestRate > 0 && (
                      <span className="chip chip-success">melhor</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
