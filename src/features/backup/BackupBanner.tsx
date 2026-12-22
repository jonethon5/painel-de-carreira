import { DatabaseBackup, Download, X } from 'lucide-react';
import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { useNow } from '../../app/useNow';
import { daysSinceBackup, hasUserData, shouldWarnBackup } from '../../domain/backup';
import { useBackupExport } from './useBackupExport';

/** Guardado só nesta aba: "Depois" esconde o aviso até fechar o navegador. */
const DISMISS_KEY = 'painel-backup-aviso-adiado';

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** Aviso no topo quando há dados seus e o último backup tem mais de 7 dias (ou nunca houve). */
export function BackupBanner() {
  const data = useData();
  const now = useNow();
  const toast = useToast();
  const exportBackup = useBackupExport();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [busy, setBusy] = useState(false);

  const hasData = hasUserData([
    data.applications,
    data.tasks,
    data.resumes,
    data.tracks,
    data.topics,
    data.exercises,
    data.terms,
    data.projects,
    data.mistakes,
    data.gaps,
    data.disciplines,
    data.assessments,
    data.materials,
  ]);
  if (!data.ready || dismissed || !shouldWarnBackup(data.settings.lastBackupAt, hasData, now)) {
    return null;
  }

  const days = daysSinceBackup(data.settings.lastBackupAt, now);
  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Sem sessionStorage, o aviso só some até recarregar a página.
    }
    setDismissed(true);
  };

  const download = async () => {
    setBusy(true);
    try {
      await exportBackup();
      toast('Backup baixado');
    } catch {
      toast('Não foi possível gerar o backup');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backup-banner" role="status">
      <DatabaseBackup size={16} aria-hidden />
      <span>
        {days === null
          ? 'Você ainda não fez backup. Seus dados ficam só neste navegador.'
          : `Seu último backup foi há ${days} dias. Baixe um novo para não perder nada.`}
      </span>
      <button
        type="button"
        className="btn btn-sm btn-primary"
        disabled={busy}
        onClick={() => void download()}
      >
        <Download size={13} aria-hidden />
        Baixar backup
      </button>
      <button type="button" className="icon-btn" aria-label="Lembrar depois" onClick={dismiss}>
        <X size={15} aria-hidden />
      </button>
    </div>
  );
}
