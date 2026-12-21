import { FlaskConical, Settings, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { Topbar } from '../../components/Topbar';
import { AlertsCard } from '../alerts/AlertsCard';
import { BackupCard } from '../backup/BackupCard';
import { toLocalDate } from '../../domain/dates';
import { buildDemoPlan } from '../../domain/demo';
import { loadDemoData } from '../../storage/demo';
import { GoalCard } from './GoalCard';
import { StudyLimitsCard } from './StudyLimitsCard';

export function SettingsPage() {
  const data = useData();
  const { store } = data;
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const hasDemo = [
    data.applications,
    data.tasks,
    data.tracks,
    data.topics,
    data.mistakes,
    data.gaps,
    data.disciplines,
    data.assessments,
  ].some((list) => list.some((item) => item.isDemo));

  const load = async () => {
    setBusy(true);
    try {
      const now = new Date();
      await loadDemoData(store, buildDemoPlan(toLocalDate(now), now));
      toast('Exemplo carregado em todas as abas');
    } catch {
      toast('Não foi possível carregar o exemplo');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Remover os dados de exemplo?',
      message:
        'Saem as candidaturas, tarefas, trilhas, tópicos, erros, lacunas e disciplinas de exemplo. Os seus dados ficam como estão.',
      confirmLabel: 'Remover exemplo',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await store.removeDemoData();
      toast('Exemplo removido');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Topbar crumbs={[{ label: 'Ajustes', icon: <Settings size={14} aria-hidden /> }]} />
      <div className="content content-narrow settings">
        <GoalCard />
        <StudyLimitsCard />
        <BackupCard />
        <AlertsCard />
        <section className="settings-card">
          <h2>
            <FlaskConical size={16} aria-hidden />
            Dados de exemplo
          </h2>
          <p className="muted">
            Preenche todas as abas com dados fictícios (candidaturas, tarefas, trilhas de Java, SQL
            e React, revisões, erros, lacunas e disciplinas da faculdade) para você ver como tudo
            funciona. Ficam marcados como exemplo e saem com um clique, sem mexer nos seus dados.
          </p>
          {hasDemo ? (
            <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
              <Trash2 size={14} aria-hidden />
              Remover dados de exemplo
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={load}>
              <FlaskConical size={14} aria-hidden />
              Carregar dados de exemplo
            </button>
          )}
        </section>
        <p className="muted">O PIN para proteger o app chega na próxima etapa.</p>
      </div>
    </>
  );
}
