import { Settings } from 'lucide-react';
import { Topbar } from '../../components/Topbar';

export function SettingsPage() {
  return (
    <>
      <Topbar crumbs={[{ label: 'Ajustes', icon: <Settings size={14} aria-hidden /> }]} />
      <div className="content">
        <p className="muted">Em construção.</p>
      </div>
    </>
  );
}
