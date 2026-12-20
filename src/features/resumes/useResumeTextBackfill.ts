import { useEffect, useState } from 'react';
import { useData } from '../../app/contexts';
import { canExtractText, extractResumeText } from './resumeText';

/** Versões já tentadas nesta sessão (deu certo ou não), para não ler de novo. */
const tried = new Set<string>();
const reading = new Set<string>();

/**
 * Lê sozinho o texto dos currículos enviados antes (PDF, Word, .odt, .txt) que ainda não têm,
 * e guarda na própria versão. Devolve true enquanto estiver lendo.
 */
export function useResumeTextBackfill(): boolean {
  const { store, resumes } = useData();
  const [, setFinished] = useState(0);
  const pending = resumes.filter(
    (r) => !r.text?.trim() && canExtractText(r.mimeType) && !tried.has(r.id),
  );
  const pendingKey = pending.map((r) => r.id).join(',');

  useEffect(() => {
    for (const id of pendingKey ? pendingKey.split(',') : []) {
      if (reading.has(id)) continue;
      reading.add(id);
      void (async () => {
        try {
          const file = await store.resumes.getFile(id);
          const text = file && (await extractResumeText(file.data, file.mimeType));
          if (text) await store.resumes.update(id, { text });
        } catch {
          // Sem texto: a pessoa ainda pode colar à mão.
        } finally {
          tried.add(id);
          reading.delete(id);
          setFinished((n) => n + 1);
        }
      })();
    }
  }, [pendingKey, store]);

  return pending.length > 0;
}
