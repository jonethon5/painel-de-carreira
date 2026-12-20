import { FileText, FolderOpen, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { formatBytes } from '../../domain/base64';
import { formatFullDate, toLocalDate } from '../../domain/dates';
import { openResume, RESUME_ACCEPT, uploadResume } from './resumeFiles';

interface ResumePickerProps {
  value: string;
  onChange: (resumeId: string) => void;
}

/** Escolhe a versão do currículo usada na vaga, ou envia uma nova. Opcional. */
export function ResumePicker({ value, onChange }: ResumePickerProps) {
  const { store, resumes } = useData();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectId = useId();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = resumes.find((r) => r.id === value);
  const sorted = [...resumes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const resume = await uploadResume(store, file);
      onChange(resume.id);
      toast('Currículo enviado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar o arquivo.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor={selectId}>
        Currículo usado (opcional)
      </label>
      {selected ? (
        <div className="file-box">
          <FileText size={18} aria-hidden />
          <div className="file-info">
            <div className="file-name">{selected.name}</div>
            <div className="file-meta">
              {selected.fileName} · {formatBytes(selected.size)} · enviado em{' '}
              {formatFullDate(toLocalDate(new Date(selected.createdAt)))}
            </div>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() =>
              openResume(store, selected.id, selected.fileName).catch((e: Error) =>
                setError(e.message),
              )
            }
          >
            <FolderOpen size={14} aria-hidden />
            Abrir
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Tirar o currículo desta vaga"
            onClick={() => onChange('')}
          >
            <X size={15} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="file-actions">
          {sorted.length > 0 && (
            <select
              id={selectId}
              className="input"
              style={{ flex: '1 1 200px', width: 'auto' }}
              value=""
              onChange={(e) => e.target.value && onChange(e.target.value)}
            >
              <option value="">Escolher uma versão salva…</option>
              {sorted.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn"
            style={{ height: 32 }}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={14} aria-hidden />
            {busy ? 'Enviando…' : 'Enviar arquivo'}
          </button>
        </div>
      )}
      <input
        ref={inputRef}
        id={sorted.length === 0 && !selected ? selectId : undefined}
        type="file"
        accept={RESUME_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      <span className="field-hint">
        PDF, Word ou .txt, até 5 MB. O texto é lido no aparelho para comparar com a vaga; o arquivo
        fica só aqui e vai no backup.
      </span>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
