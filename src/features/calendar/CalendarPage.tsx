import { CalendarDays } from 'lucide-react';
import { Topbar } from '../../components/Topbar';

export function CalendarPage() {
  return (
    <>
      <Topbar crumbs={[{ label: 'Calendário', icon: <CalendarDays size={14} aria-hidden /> }]} />
      <div className="content">
        <p className="muted">Em construção.</p>
      </div>
    </>
  );
}
