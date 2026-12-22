import { format } from 'date-fns';
import { AlertTriangle, DatabaseBackup, Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { Modal } from '../../components/Modal';
import {
  daysSinceBackup,
  parseBackup,
  summarizeBackup,
  type BackupSummary,
} from '../../domain/backup';
import type { BackupData } from '../../domain/types';
import type { ImportMode } from '../../storage/types';
import { useBackupExport } from './useBackupExport';

/** Arquivos maiores que isso nem são lidos (backup com muitos currículos fica grande). */
const MAX_FILE_BYTES = 100 * 1024 * 1024;

const COUNT_LABELS: [keyof Omit<BackupSummary, 'exportedAt'>, string, string][] = [
  ['applications', 'candidatura', 'candidaturas'],
  ['tasks', 'tarefa', 'tarefas'],
  ['resumes', 'currículo', 'currículos'],
  ['tracks', 'trilha', 'trilhas'],
  ['topics', 'tópico', 'tópicos'],
  ['exercises', 'exercício', 'exercícios'],
  ['terms', 'termo', 'termos'],
  ['projects', 'projeto', 'projetos'],
  ['mistakes', 'erro', 'erros'],
  ['gaps', 'lacuna', 'lacunas'],
  ['disciplines', 'disciplina', 'disciplinas'],
  ['assessments', 'avaliação ou trabalho', 'avaliações e trabalhos'],
  ['materials', 'material em PDF', 'materiais em PDF'],
];

function describeCounts(summary: Omit<BackupSummary, 'exportedAt'>): string {
  const parts = COUNT_LABELS.filter(([key]) => summary[key] > 0).map(
    ([key, one, many]) => `${summary[key]} ${summary[key] === 1 ? one : many}`,
  );
  return parts.length ? parts.join(', ') : 'nenhum registro';
}

function lastBackupText(lastBackupAt: string | undefined, now: Date): string {
  const days = daysSinceBackup(lastBackupAt, now);
  if (days === null || !lastBackupAt) return 'Você ainda não fez nenhum backup.';
  const when = format(new Date(lastBackupAt), "dd/MM/yyyy 'às' HH:mm");
  if (days === 0) return `Último backup: hoje (${when}).`;
  if (days === 1) return `Último backup: ontem (${when}).`;
  return `Último backup: há ${days} dias (${when}).`;
}

interface Pending {
  fileName: string;
  data: BackupData;
  summary: BackupSummary;
}

export function BackupCard() {
  const data = useData();
  const { store, settings } = data;
  const toast = useToast();
  const exportBackup = useBackupExport();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [saveFirst, setSaveFirst] = useState(true);

  const days = daysSinceBackup(settings.lastBackupAt, new Date());
  const stale = days === null || days > 7;

  const current = {
    applications: data.applications.length,
    tasks: data.tasks.length,
    resumes: data.resumes.length,
    tracks: data.tracks.length,
    topics: data.topics.length,
    exercises: data.exercises.length,
    terms: data.terms.length,
    projects: data.projects.length,
    mistakes: data.mistakes.length,
    gaps: data.gaps.length,
    disciplines: data.disciplines.length,
    assessments: data.assessments.length,
    materials: data.materials.length,
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await exportBackup();
      toast('Backup baixado');
    } catch {
      setError('Não foi possível gerar o backup.');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;
    setError('');
    if (file.size > MAX_FILE_BYTES) {
      setError('Arquivo grande demais para ser um backup do Painel.');
      return;
    }
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMode('merge');
    setSaveFirst(true);
    setPending({ fileName: file.name, data: result.data, summary: summarizeBackup(result.data) });
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (mode === 'replace' && saveFirst) await exportBackup();
      await store.importBackup(pending.data, mode);
      setPending(null);
      toast(mode === 'merge' ? 'Backup mesclado' : 'Dados substituídos pelo backup');
    } catch {
      setPending(null);
      setError('Não foi possível restaurar. Nada foi alterado.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-card">
      <h2>
        <DatabaseBackup size={16} aria-hidden />
        Backup
      </h2>
      <p className="muted">
        Seus dados ficam só neste navegador. Se ele for limpo ou você trocar de aparelho, eles se
        perdem. O backup é um arquivo .json com tudo (inclusive os currículos), salvo onde você
        quiser. Nada é enviado para a internet.
      </p>
      <p className={stale ? 'backup-status is-stale' : 'backup-status'}>
        {stale && <AlertTriangle size={14} aria-hidden />}
        {lastBackupText(settings.lastBackupAt, new Date())}
      </p>
      <div className="settings-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void download()}
        >
          <Download size={14} aria-hidden />
          Baixar backup
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={14} aria-hidden />
          Restaurar de um arquivo
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </div>
      {error && (
        <p className="notice notice-danger" role="alert">
          {error}
        </p>
      )}

      <Modal
        open={pending !== null}
        title="Restaurar backup"
        onClose={() => !busy && setPending(null)}
        actions={
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setPending(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className={mode === 'replace' ? 'btn btn-danger' : 'btn btn-primary'}
              disabled={busy}
              onClick={() => void restore()}
            >
              {mode === 'merge' ? 'Mesclar' : 'Substituir tudo'}
            </button>
          </>
        }
      >
        {pending && (
          <div className="restore-body">
            <p>
              <strong>{pending.fileName}</strong>
              <br />
              <span className="muted">
                Feito em {format(new Date(pending.summary.exportedAt), "dd/MM/yyyy 'às' HH:mm")}:{' '}
                {describeCounts(pending.summary)}.
              </span>
            </p>
            <fieldset className="restore-modes">
              <legend className="sr-only">Como restaurar</legend>
              <label className="restore-mode">
                <input
                  type="radio"
                  name="restore-mode"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                />
                <span>
                  <span>
                    <strong>Mesclar com o que está aqui</strong> (recomendado)
                  </span>
                  <span className="muted">
                    Junta os dois. Quando o mesmo registro existe nos dois lados, fica a versão
                    alterada por último. Nada some.
                  </span>
                </span>
              </label>
              <label className="restore-mode">
                <input
                  type="radio"
                  name="restore-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />
                <span>
                  <strong>Substituir tudo pelo backup</strong>
                  <span className="muted">
                    Apaga o que está aqui ({describeCounts(current)}) e deixa só o que veio no
                    arquivo.
                  </span>
                </span>
              </label>
            </fieldset>
            {mode === 'replace' && (
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={saveFirst}
                  onChange={(e) => setSaveFirst(e.target.checked)}
                />
                Baixar um backup do que está aqui antes de substituir
              </label>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
