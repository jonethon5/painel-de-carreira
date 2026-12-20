import { BellRing, CheckCircle2, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { applicationStatusPatch } from '../../domain/applications';
import { APPLICATION_STATUS_LABELS } from '../../domain/enums';
import { STALE_DAYS, type StaleApplication } from '../../domain/insights';
import type { Application } from '../../domain/types';

/** Candidaturas sem movimento: cobrar retorno ou encerrar como sem resposta. */
export function StaleCard({ items }: { items: StaleApplication[] }) {
  const { store } = useData();
  const toast = useToast();

  const followUp = async (app: Application) => {
    await store.applications.update(app.id, { lastFollowUpAt: new Date().toISOString() });
    toast(`Anotado. Se nada mudar, volta aqui em ${STALE_DAYS} dias`);
  };

  const close = async (app: Application) => {
    await store.applications.update(
      app.id,
      applicationStatusPatch(app, 'closed', new Date(), 'no_response'),
    );
    toast(`${app.company} encerrada · sem resposta`);
  };

  return (
    <section>
      <h2 className="section-title">
        Paradas há {STALE_DAYS}+ dias
        {items.length > 0 && <span className="section-count">{items.length}</span>}
      </h2>
      {items.length === 0 ? (
        <p className="agenda-empty">
          <CheckCircle2 size={14} aria-hidden /> Tudo andando: nenhuma candidatura parada.
        </p>
      ) : (
        <ul className="stale-list">
          {items.map(({ app, idleDays }) => (
            <li key={app.id}>
              <Link to={`/candidaturas?abrir=${app.id}`} className="stale-main">
                <span className="stale-title">
                  {app.company} <span className="muted">· {app.role}</span>
                </span>
                <span className="stale-meta">
                  {APPLICATION_STATUS_LABELS[app.status]} · {idleDays} dias sem movimento
                  {app.lastFollowUpAt && ' · já cobrou antes'}
                </span>
              </Link>
              <span className="stale-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void followUp(app)}
                  title="Marca que você cobrou retorno hoje"
                >
                  <BellRing size={13} aria-hidden />
                  Cobrei
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => void close(app)}
                  title="Encerrar como sem resposta"
                  aria-label={`Encerrar ${app.company} como sem resposta`}
                >
                  <XCircle size={13} aria-hidden />
                  <span className="hide-mobile">Sem resposta</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
