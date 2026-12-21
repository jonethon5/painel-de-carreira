import { useId, useRef, useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { formatBytes } from '../../domain/base64';
import { formatFullDate, toLocalDate } from '../../domain/dates';
import { RESUME_ACCEPT, uploadResume } from './resumeFiles';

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
        Currículo usado
      </label>
      <div className="resume-pick">
        <select
          id={selectId}
          className="input"
          value={selected ? selected.id : ''}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={`${selectId}-hint`}
          title={
            selected
              ? `${selected.fileName} · enviado em ${formatFullDate(toLocalDate(new Date(selected.createdAt)))}`
              : 'PDF, Word ou .txt, até 5 MB'
          }
        >
          <option value="">
            {sorted.length === 0
              ? 'Nenhum currículo enviado ainda'
              : 'Nenhum (escolher uma versão…)'}
          </option>
          {sorted.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {formatBytes(r.size)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? 'Enviando…' : 'Anexar arquivo'}
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={RESUME_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Arquivo do currículo"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      {/* Fica para leitores de tela e na dica do campo; a tela mostra só a escolha. */}
      <span className="sr-only" id={`${selectId}-hint`}>
        {selected ? (
          <>
            {selected.fileName} · enviado em{' '}
            {formatFullDate(toLocalDate(new Date(selected.createdAt)))}.{' '}
          </>
        ) : null}
        PDF, Word ou .txt, até 5 MB. O texto é lido no aparelho; o arquivo fica só aqui e vai no
        backup.
      </span>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
