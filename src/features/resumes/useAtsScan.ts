import { useEffect, useState } from 'react';
import { useData } from '../../app/contexts';
import { atsScan, atsSummary, type AtsInput, type AtsReport } from '../../domain/atsScan';
import type { AtsResult } from '../../domain/types';
import { readAtsDocument } from './atsDocument';

interface ScanState {
  key: string;
  input?: AtsInput;
  report?: AtsReport;
  error?: string;
}

const comparable = (result: AtsResult | undefined) =>
  result ? JSON.stringify({ ...result, scannedAt: '' }) : '';

/**
 * Lê o arquivo do currículo e roda o scanner de ATS. O resultado fica guardado no
 * próprio currículo (entra no backup), mas só é regravado quando muda.
 */
export function useAtsScan(resumeId: string | undefined) {
  const { store } = useData();
  const [round, setRound] = useState(0);
  const [state, setState] = useState<ScanState>({ key: '' });
  const key = resumeId ? `${resumeId}:${round}` : '';

  useEffect(() => {
    if (!resumeId) return;
    let cancelled = false;
    void (async () => {
      try {
        const resume = await store.resumes.get(resumeId);
        const file = await store.resumes.getFile(resumeId);
        if (!resume || !file) throw new Error('O arquivo deste currículo não está no aparelho.');
        const input = await readAtsDocument(file.data, file.mimeType, resume.fileName);
        const now = new Date();
        const report = atsScan(input, now);
        if (cancelled) return;
        setState({ key, input, report });
        const summary = atsSummary(report, now);
        if (comparable(resume.ats) !== comparable(summary)) {
          await store.resumes.update(resumeId, { ats: summary });
        }
      } catch (e) {
        if (!cancelled) {
          setState({
            key,
            error: e instanceof Error ? e.message : 'Não foi possível analisar o arquivo.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, resumeId, store]);

  const current = state.key === key ? state : undefined;
  return {
    reading: Boolean(resumeId) && !current,
    input: current?.input,
    report: current?.report,
    error: current?.error,
    rescan: () => setRound((n) => n + 1),
  };
}
