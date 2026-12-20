import { useCallback } from 'react';
import { useData } from '../../app/contexts';
import { backupFileName } from '../../domain/backup';

/** Salva um arquivo no aparelho, sem passar por nenhum servidor. */
function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // Dá tempo do navegador começar o download antes de liberar a memória.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Gera o backup, baixa o .json e anota a data do último backup. */
export function useBackupExport() {
  const { store } = useData();
  return useCallback(async () => {
    const now = new Date();
    const data = await store.exportBackup(now);
    downloadFile(backupFileName(now), JSON.stringify(data, null, 2), 'application/json');
    await store.settings.update({ lastBackupAt: now.toISOString() });
  }, [store]);
}
