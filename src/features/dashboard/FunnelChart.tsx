import type { Funnel } from '../../domain/dashboard';

/** Funil em barras horizontais, tudo em relação às candidaturas enviadas. */
export function FunnelChart({ funnel }: { funnel: Funnel }) {
  const base = Math.max(funnel.sent, 1);
  const rows = [
    { label: 'Enviadas', value: funnel.sent, note: '' },
    {
      label: 'Chegaram a teste/entrevista',
      value: funnel.interviews,
      note: funnel.sent > 0 ? `${funnel.interviewRate}%` : '',
    },
    { label: 'Ainda em andamento', value: funnel.active, note: '' },
  ];

  if (funnel.sent === 0) {
    return <p className="muted">Nenhuma candidatura enviada ainda.</p>;
  }

  return (
    <ul className="funnel">
      {rows.map((row) => (
        <li key={row.label}>
          <span className="funnel-label">{row.label}</span>
          <span className="funnel-track">
            <span style={{ width: `${(row.value / base) * 100}%` }} />
          </span>
          <span className="funnel-value">
            {row.value}
            {row.note && <span className="muted"> · {row.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
