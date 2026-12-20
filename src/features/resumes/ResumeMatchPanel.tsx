import { Check, ClipboardCopy, FileText, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { bestResumeFor, resumeMatch, resumeTailorPrompt } from '../../domain/resumeMatch';
import type { Resume } from '../../domain/types';
import { ResumeTextDialog } from './ResumeTextDialog';
import { useResumeTextBackfill } from './useResumeTextBackfill';

interface ResumeMatchPanelProps {
  jobDescription: string;
  resumeId: string;
  company: string;
  role: string;
  onPickResume: (resumeId: string) => void;
}

/** Currículo × vaga: quanto das tecnologias da vaga o currículo cobre. Tudo no aparelho. */
export function ResumeMatchPanel({
  jobDescription: typedDescription,
  resumeId,
  company,
  role,
  onPickResume,
}: ResumeMatchPanelProps) {
  const { resumes } = useData();
  const toast = useToast();
  const [editing, setEditing] = useState<Resume | null>(null);
  const reading = useResumeTextBackfill();
  // A comparação roda depois da digitação, sem travar o campo da descrição.
  const jobDescription = useDeferredValue(typedDescription);

  const selected = resumes.find((r) => r.id === resumeId);
  const withText = resumes.filter((r) => r.text?.trim());
  const best = bestResumeFor(jobDescription, withText);
  const compared = selected?.text?.trim() ? selected : (best?.resume ?? withText[0]);
  const match =
    compared?.text && jobDescription.trim() ? resumeMatch(jobDescription, compared.text) : null;

  const copy = async () => {
    if (!compared?.text || !match) return;
    const ok = await copyToClipboard(
      resumeTailorPrompt({ company, role, jobDescription }, compared.text, match),
    );
    toast(ok ? 'Pedido copiado. Cole no Claude.' : 'Não foi possível copiar');
  };

  const dialog = <ResumeTextDialog resume={editing} onClose={() => setEditing(null)} />;

  if (!typedDescription.trim()) {
    return (
      <div className="match-panel" aria-label="Currículo × vaga">
        <p className="match-title">Currículo × vaga</p>
        <p className="field-hint">
          Cole a descrição da vaga acima para ver o quanto o seu currículo cobre.
        </p>
      </div>
    );
  }

  if (!compared) {
    return (
      <div className="match-panel" aria-label="Currículo × vaga">
        <p className="match-title">Currículo × vaga</p>
        {reading ? (
          <p className="field-hint" role="status">
            Lendo o texto dos seus currículos…
          </p>
        ) : (
          <p className="field-hint">
            {resumes.length === 0
              ? 'Envie o seu currículo acima (PDF, Word ou .txt) para comparar com a vaga.'
              : 'Não consegui ler o texto do arquivo (PDF escaneado vira imagem). Cole o texto para comparar.'}
          </p>
        )}
        {selected && !reading && (
          <button type="button" className="btn" onClick={() => setEditing(selected)}>
            <FileText size={14} aria-hidden />
            Colar texto de “{selected.name}”
          </button>
        )}
        {dialog}
      </div>
    );
  }

  const better =
    best && best.resume.id !== compared.id && best.score > (match?.score ?? 0) ? best : undefined;

  return (
    <div className="match-panel" aria-label="Currículo × vaga">
      <div className="match-head">
        <p className="match-title">Currículo × vaga</p>
        <button type="button" className="btn btn-ghost" onClick={() => setEditing(compared)}>
          <FileText size={14} aria-hidden />
          Editar texto
        </button>
      </div>
      <p className="field-hint">
        Comparando com <strong>{compared.name}</strong>
        {compared.id !== resumeId && ' (a versão com texto que mais combina)'}.
      </p>
      {selected && !selected.text?.trim() && (
        <button type="button" className="btn btn-ghost" onClick={() => setEditing(selected)}>
          <FileText size={14} aria-hidden />
          Colar texto de “{selected.name}”
        </button>
      )}

      {match?.score === null ? (
        <p className="field-hint">
          Não achei tecnologias conhecidas na descrição. Veja os termos que se repetem abaixo.
        </p>
      ) : (
        match && (
          <div className="match-score">
            <strong>{match.score}%</strong>
            <span className="progress match-bar" aria-hidden>
              <span style={{ width: `${match.score}%` }} />
            </span>
            <span className="muted">
              {match.matched.length} de {match.matched.length + match.missing.length} itens da vaga
            </span>
          </div>
        )
      )}

      {better && (
        <p className="notice match-notice">
          A versão “{better.resume.name}” combina mais ({better.score}%).
          <button type="button" className="btn" onClick={() => onPickResume(better.resume.id)}>
            Usar esta
          </button>
        </p>
      )}

      {match && match.missing.length > 0 && (
        <div className="match-group">
          <span className="match-label">Falta no currículo</span>
          <div className="match-chips">
            {match.missing.map((skill) => (
              <span key={skill} className="chip chip-danger">
                <X size={11} aria-hidden />
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
      {match && match.matched.length > 0 && (
        <div className="match-group">
          <span className="match-label">Já tem</span>
          <div className="match-chips">
            {match.matched.map((skill) => (
              <span key={skill} className="chip chip-success">
                <Check size={11} aria-hidden />
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
      {match && match.terms.length > 0 && (
        <div className="match-group">
          <span className="match-label">Termos que se repetem na vaga</span>
          <div className="match-chips">
            {match.terms.map((t) => (
              <span
                key={t.term}
                className={`chip ${t.inResume ? 'chip-success' : ''}`}
                title={`${t.count} vezes na vaga${t.inResume ? ', aparece no currículo' : ''}`}
              >
                {t.inResume ? <Check size={11} aria-hidden /> : null}
                {t.term}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="match-actions">
        <button type="button" className="btn" onClick={() => void copy()}>
          <ClipboardCopy size={14} aria-hidden />
          Copiar pedido para ajustar o currículo
        </button>
        <span className="field-hint">E-mail e telefone saem do pedido.</span>
      </div>
      {dialog}
    </div>
  );
}
