import { useCallback } from 'react';
import { useData } from '../../app/contexts';
import { downloadFile } from '../../components/download';
import { backupFileName } from '../../domain/backup';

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
