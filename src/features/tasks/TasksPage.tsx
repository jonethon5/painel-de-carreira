import { ListChecks } from 'lucide-react';
import { Topbar } from '../../components/Topbar';

export function TasksPage() {
  return (
    <>
      <Topbar crumbs={[{ label: 'Tarefas', icon: <ListChecks size={14} aria-hidden /> }]} />
      <div className="content">
        <p className="muted">Em construção.</p>
      </div>
    </>
  );
}
