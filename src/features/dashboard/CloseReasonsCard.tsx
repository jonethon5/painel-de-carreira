import { CLOSE_REASON_LABELS } from '../../domain/enums';
import type { ReasonCount } from '../../domain/insights';

/** Por que as candidaturas encerram: mostra onde está o gargalo. */
export function CloseReasonsCard({ reasons }: { reasons: ReasonCount[] }) {
  const top = reasons[0];
  return (
    <section className="dash-card">
      <h2 className="dash-card-title">Por que encerram</h2>
      {reasons.length === 0 ? (
        <p className="muted">Nenhuma candidatura encerrada ainda.</p>
      ) : (
        <>
          <ul className="funnel funnel-compact">
            {reasons.map((r) => (
              <li key={r.reason}>
                <span className="funnel-label">{CLOSE_REASON_LABELS[r.reason]}</span>
                <span className="funnel-track">
                  <span style={{ width: `${(r.count / (top?.count ?? 1)) * 100}%` }} />
                </span>
                <span className="funnel-value">
                  {r.count}
                  <span className="muted"> · {r.percent}%</span>
                </span>
              </li>
            ))}
          </ul>
          {top && <p className="dash-hint">{hintFor(top.reason)}</p>}
        </>
      )}
    </section>
  );
}

function hintFor(reason: ReasonCount['reason']): string {
  switch (reason) {
    case 'more_experience':
      return 'O que mais pesa é experiência: projetos no portfólio e no currículo contam como prática.';
    case 'no_response':
      return 'O que mais pesa é o silêncio: cobre retorno e veja em O que dá resultado qual plataforma responde mais.';
    case 'rejected':
      return 'O que mais pesa é recusa: veja em O que estudar agora o que reforçar antes da próxima.';
    case 'graduation_required':
    case 'bachelor_required':
      return 'O que mais pesa é a formação: priorize vagas de estágio e as que não pedem diploma.';
    default:
      return 'Encerrar com o motivo certo deixa essas estatísticas mais úteis.';
  }
}
