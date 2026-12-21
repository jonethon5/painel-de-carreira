import { Braces, Check, ClipboardCopy, FileText, HelpCircle, Minus, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import {
  reportJsonWithoutPeople,
  tailorPromptWithoutPeople,
  type PeopleToHide,
} from '../../domain/contacts';
import {
  bestResumeFor,
  resumeMatch,
  type MatchItem,
  type ResumeMatchReport,
} from '../../domain/resumeMatch';
import type { Resume } from '../../domain/types';
import { ResumeTextDialog } from './ResumeTextDialog';
import { useResumeTextBackfill } from './useResumeTextBackfill';

interface ResumeMatchPanelProps {
  jobDescription: string;
  resumeId: string;
  company: string;
  role: string;
  onPickResume: (resumeId: string) => void;
  /** Contatos e e-mail do processo: nunca entram no que é copiado. */
  people?: PeopleToHide;
}

const NO_PEOPLE: PeopleToHide = { contacts: [] };

const GROUP_LABEL = { exigido: 'Exigido', desejavel: 'Desejável' } as const;
const percent = (value: number) => `${Math.round(value * 100)}%`;

function ItemRow({ item }: { item: MatchItem }) {
  return (
    <li className="match-row" data-score={item.nota}>
      <span className="match-row-icon" aria-hidden>
        {item.nota === 1 ? (
          <Check size={13} />
        ) : item.nota === 0.5 ? (
          <Minus size={13} />
        ) : (
          <X size={13} />
        )}
      </span>
      <div className="match-row-main">
        <span className="match-row-title">
          {item.item}
          <span className="match-row-group" data-group={item.grupo}>
            {GROUP_LABEL[item.grupo]}
          </span>
        </span>
        {item.nota === 0.5 && item.falta && <span className="match-row-note">{item.falta}</span>}
        {item.nota === 1 && item.evidencia && (
          <span className="match-row-note">“{item.evidencia}”</span>
        )}
      </div>
    </li>
  );
}

function ItemList({ title, items }: { title: string; items: MatchItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="match-group">
      <span className="match-label">
        {title} <span className="muted">{items.length}</span>
      </span>
      <ul className="match-rows">
        {items.map((item) => (
          <ItemRow key={`${item.grupo}-${item.item}`} item={item} />
        ))}
      </ul>
    </div>
  );
}

function Breakdown({ report }: { report: ResumeMatchReport }) {
  const parts = [
    report.grupos.exigido && `Exigidos ${percent(report.grupos.exigido.nota)}`,
    report.grupos.desejavel && `Desejáveis ${percent(report.grupos.desejavel.nota)}`,
    report.grupos.formacao && `Formação ${percent(report.grupos.formacao.nota)}`,
  ].filter(Boolean);
  const weights = [
    report.grupos.exigido && `${percent(report.grupos.exigido.peso)} exigidos`,
    report.grupos.desejavel && `${percent(report.grupos.desejavel.peso)} desejáveis`,
    report.grupos.formacao && `${percent(report.grupos.formacao.peso)} formação`,
  ].filter(Boolean);
  return (
    <p className="match-breakdown" title={`Pesos: ${weights.join(', ')}`}>
      {parts.join(' · ')}
    </p>
  );
}

/** Currículo × vaga: aderência com pesos, o que já tem, o que é parcial e o que falta. */
export function ResumeMatchPanel({
  jobDescription: typedDescription,
  resumeId,
  company,
  role,
  onPickResume,
  people = NO_PEOPLE,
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
  const report =
    compared?.text && jobDescription.trim() ? resumeMatch(jobDescription, compared.text) : null;

  const copy = async (text: string, done: string) => {
    const ok = await copyToClipboard(text);
    toast(ok ? done : 'Não foi possível copiar');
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

  const score = report?.percentual ?? null;
  const better =
    best && best.resume.id !== compared.id && best.score > (score ?? 0) ? best : undefined;
  const all = report ? [...report.exigidos, ...report.desejaveis] : [];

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

      {report && score === null ? (
        <p className="field-hint">
          Não achei tecnologias conhecidas nem formação na descrição desta vaga.
        </p>
      ) : (
        report &&
        score !== null && (
          <>
            <div className="match-score">
              <strong>{score}%</strong>
              <span className="match-band" data-band={report.faixa}>
                aderência {report.faixa}
              </span>
              <span className="progress match-bar" aria-hidden>
                <span style={{ width: `${score}%` }} />
              </span>
            </div>
            <Breakdown report={report} />
          </>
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

      {report && (
        <>
          <ItemList title="Já tem" items={all.filter((i) => i.nota === 1)} />
          <ItemList title="Parcial" items={all.filter((i) => i.nota === 0.5)} />
          <ItemList title="Falta" items={all.filter((i) => i.nota === 0)} />

          {report.formacao && (
            <div className="match-group">
              <span className="match-label">Formação</span>
              <p className="match-education" data-score={report.formacao.nota}>
                {report.formacao.nota === 1
                  ? 'Atende'
                  : report.formacao.nota === 0.5
                    ? 'Atende em parte'
                    : 'Não encontrei no currículo'}
                {report.formacao.evidencia && <span> · “{report.formacao.evidencia}”</span>}
                <span className="match-row-note">A vaga pede: {report.formacao.pedido}</span>
              </p>
            </div>
          )}

          {report.responsabilidades.length > 0 && (
            <p className="field-hint">
              Citados só nas responsabilidades (não contam na nota):{' '}
              {report.responsabilidades.join(', ')}.
            </p>
          )}

          {report.sugestoes.length > 0 && (
            <div className="match-group">
              <span className="match-label">Perguntas para você</span>
              <ul className="match-questions">
                {report.sugestoes.map((s) => (
                  <li key={s}>
                    <HelpCircle size={13} aria-hidden />
                    {s}
                  </li>
                ))}
              </ul>
              <span className="field-hint">Só inclua no currículo o que você realmente fez.</span>
            </div>
          )}
        </>
      )}

      <div className="match-actions">
        <button
          type="button"
          className="btn"
          disabled={!report}
          onClick={() =>
            report &&
            compared.text &&
            void copy(
              tailorPromptWithoutPeople(
                { company, role, jobDescription },
                compared.text,
                report,
                people,
              ),
              'Pedido copiado. Cole no Claude.',
            )
          }
        >
          <ClipboardCopy size={14} aria-hidden />
          Copiar pedido para ajustar o currículo
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!report}
          onClick={() =>
            report && void copy(reportJsonWithoutPeople(report, people), 'Análise copiada em JSON')
          }
        >
          <Braces size={14} aria-hidden />
          Copiar análise (JSON)
        </button>
        <span className="field-hint">
          O pedido manda o Claude perguntar antes de incluir qualquer coisa. E-mails, telefones e os
          contatos da vaga saem dele e da análise.
        </span>
      </div>
      {dialog}
    </div>
  );
}
