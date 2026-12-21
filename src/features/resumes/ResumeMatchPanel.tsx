import { Braces, Check, ClipboardCopy, FileText, HelpCircle, Minus, X } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import {
  reportJsonWithoutPeople,
  tailorPromptWithoutPeople,
  type PeopleToHide,
} from '../../domain/contacts';
import type { MatchItem, ResumeMatchReport } from '../../domain/resumeMatch';
import type { Resume } from '../../domain/types';
import { ResumeTextDialog } from './ResumeTextDialog';
import { useResumeMatch, type ResumeMatchState } from './useResumeMatch';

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
          <span className="match-row-note">“{item.evidencia.replace(/^[-–•*]\s*/, '')}”</span>
        )}
      </div>
    </li>
  );
}

function ItemList({ title, items, kind }: { title: string; items: MatchItem[]; kind: string }) {
  return (
    <div className="match-group match-column" data-kind={kind}>
      <span className="match-label">
        {title} <span className="muted">{items.length}</span>
      </span>
      {items.length === 0 ? (
        <p className="match-empty muted">Nada aqui.</p>
      ) : (
        <ul className="match-rows">
          {items.map((item) => (
            <ItemRow key={`${item.grupo}-${item.item}`} item={item} />
          ))}
        </ul>
      )}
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
export function ResumeMatchPanel(props: Omit<ResumeMatchViewProps, 'match'>) {
  const match = useResumeMatch(props.jobDescription, props.resumeId);
  return <ResumeMatchView {...props} match={match} />;
}

interface ResumeMatchViewProps extends ResumeMatchPanelProps {
  /** Resultado de `useResumeMatch`, calculado por quem mostra o painel. */
  match: ResumeMatchState;
}

/** O painel com o cálculo já feito (a janela da candidatura usa o % também na aba). */
export function ResumeMatchView({
  match,
  resumeId,
  company,
  role,
  onPickResume,
  people = NO_PEOPLE,
}: ResumeMatchViewProps) {
  const toast = useToast();
  const [editing, setEditing] = useState<Resume | null>(null);
  const { jobDescription, hasDescription, selected, compared, better, report, score, reading } =
    match;

  const copy = async (text: string, done: string) => {
    const ok = await copyToClipboard(text);
    toast(ok ? done : 'Não foi possível copiar');
  };

  const dialog = <ResumeTextDialog resume={editing} onClose={() => setEditing(null)} />;

  if (!hasDescription) {
    return (
      <div className="match-panel" aria-label="Currículo × vaga">
        <p className="field-hint">
          Cole a descrição da vaga acima para ver o quanto o seu currículo cobre.
        </p>
      </div>
    );
  }

  if (!compared) {
    return (
      <div className="match-panel" aria-label="Currículo × vaga">
        {reading ? (
          <p className="field-hint" role="status">
            Lendo o texto dos seus currículos…
          </p>
        ) : (
          <p className="field-hint">
            {match.hasResumes
              ? 'Não consegui ler o texto do arquivo (PDF escaneado vira imagem). Cole o texto para comparar.'
              : 'Envie o seu currículo acima (PDF, Word ou .txt) para comparar com a vaga.'}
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

  const all = report ? [...report.exigidos, ...report.desejaveis] : [];

  return (
    <div className="match-panel" aria-label="Currículo × vaga">
      {report && score !== null ? (
        <div className="match-summary">
          <strong className="match-percent">{score}%</strong>
          <span className="match-band" data-band={report.faixa}>
            aderência {report.faixa}
          </span>
          <span className="progress match-bar" aria-hidden>
            <span style={{ width: `${score}%` }} />
          </span>
          <Breakdown report={report} />
        </div>
      ) : (
        report && (
          <p className="field-hint">
            Não achei tecnologias conhecidas nem formação na descrição desta vaga.
          </p>
        )
      )}

      {better && (
        <p className="match-notice">
          <span>
            A versão “{better.resume.name}” combina mais ({better.score}%).
          </span>
          <button
            type="button"
            className="match-use"
            onClick={() => onPickResume(better.resume.id)}
          >
            Usar esta
          </button>
        </p>
      )}

      {report && (
        <>
          <div className="match-columns">
            <ItemList kind="tem" title="Já tem" items={all.filter((i) => i.nota === 1)} />
            <ItemList kind="parcial" title="Parcial" items={all.filter((i) => i.nota === 0.5)} />
            <ItemList kind="falta" title="Falta" items={all.filter((i) => i.nota === 0)} />
          </div>

          <div className="match-source">
            <span className="field-hint">
              Comparando com <strong>{compared.name}</strong>
              {compared.id !== resumeId && ' (a versão com texto que mais combina)'}.
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditing(compared)}
            >
              <FileText size={14} aria-hidden />
              Editar texto
            </button>
            {selected && !selected.text?.trim() && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(selected)}
              >
                <FileText size={14} aria-hidden />
                Colar texto de “{selected.name}”
              </button>
            )}
          </div>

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
            <details className="match-details">
              <summary>
                Perguntas para você <span className="muted">{report.sugestoes.length}</span>
              </summary>
              <ul className="match-questions">
                {report.sugestoes.map((s) => (
                  <li key={s}>
                    <HelpCircle size={13} aria-hidden />
                    {s}
                  </li>
                ))}
              </ul>
              <span className="field-hint">Só inclua no currículo o que você realmente fez.</span>
            </details>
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
