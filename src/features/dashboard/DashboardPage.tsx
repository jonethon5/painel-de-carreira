import { Home } from 'lucide-react';
import { Topbar } from '../../components/Topbar';

export function DashboardPage() {
  return (
    <>
      <Topbar crumbs={[{ label: 'Início', icon: <Home size={14} aria-hidden /> }]} />
      <div className="content">
        <p className="muted">Em construção.</p>
      </div>
    </>
  );
}
