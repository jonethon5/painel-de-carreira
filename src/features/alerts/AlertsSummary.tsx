import { Bell, CalendarDays, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { alertCount, collectAlerts, type DeadlineItem } from '../../domain/alerts';
import { formatDeadline, toLocalDate } from '../../domain/dates';
import { useEnableNotifications } from './useEnableNotifications';
import { DEADLINE_KIND_LABELS, deadlineHref } from './deadlineLinks';

const SEEN_KEY = 'painel-resumo-alertas-visto';

function readSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Resumo ao abrir o app: o que está atrasado, vence hoje ou nas próximas 24h.
 * Aparece uma vez por sessão; fechar vale até fechar o navegador.
 */
export function AlertsSummary({ now }: { now: Date }) {
  const { applications, tasks, disciplines, assessments, settings, ready } = useData();
  const [seen, setSeen] = useState(readSeen);
  const enable = useEnableNotifications();
  // O resumo é do momento em que o app abriu; não fica pulando a cada minuto.
  const [openedAt] = useState(now);
  const summary = useMemo(
    () => collectAlerts(applications, tasks, openedAt, { disciplines, assessments }),
    [applications, tasks, disciplines, assessments, openedAt],
  );

  if (!ready || seen || alertCount(summary) === 0) return null;

  const close = () => {
    setSeen(true);
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Sem sessionStorage: some só até recarregar.
    }
  };
  const today = toLocalDate(openedAt);
  const showEnable = settings.notifications !== true && enable.support === 'default';

  return (
    <aside className="alerts-summary" aria-label="Resumo de prazos">
      <header className="alerts-summary-head">
        <Bell size={15} aria-hidden />
        <strong>Seus prazos</strong>
        <button type="button" className="icon-btn icon-btn-sm" aria-label="Fechar" onClick={close}>
          <X size={14} aria-hidden />
        </button>
      </header>
      <div className="alerts-summary-body">
        <Group title="Atrasados" items={summary.overdue} today={today} late onPick={close} />
        <Group title="Vencem hoje" items={summary.today} today={today} onPick={close} />
        <Group title="Próximas 24 horas" items={summary.next24h} today={today} onPick={close} />
      </div>
      <footer className="alerts-summary-foot">
        <Link to="/calendario" className="btn btn-sm" onClick={close}>
          <CalendarDays size={13} aria-hidden />
          Ver calendário
        </Link>
        {showEnable && (
          <button type="button" className="btn btn-sm" onClick={() => void enable.turnOn()}>
            <Bell size={13} aria-hidden />
            Avisar no navegador
          </button>
        )}
      </footer>
    </aside>
  );
}

function Group({
  title,
  items,
  today,
  late = false,
  onPick,
}: {
  title: string;
  items: DeadlineItem[];
  today: string;
  late?: boolean;
  onPick: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className={late ? 'is-late' : undefined}>
        {title} ({items.length})
      </h3>
      <ul>
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <Link to={deadlineHref(item)} onClick={onPick}>
              <span className={`agenda-kind kind-${item.kind}`}>
                {DEADLINE_KIND_LABELS[item.kind]}
              </span>
              <span className="alerts-summary-title">{item.title}</span>
              <span className={`alerts-summary-when${late ? ' is-late' : ''}`}>
                {formatDeadline(item.date, item.time, today)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
