import { Braces, Briefcase, Check, Minus, RefreshCw, ScanSearch } from 'lucide-react';
import { useId, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { Topbar } from '../../components/Topbar';
import {
  atsReportJson,
  robotView,
  type AtsJobComparison,
  type AtsReport,
} from '../../domain/atsScan';
import { resumeMatch, type ResumeSection } from '../../domain/resumeMatch';
import type { Application, Resume } from '../../domain/types';
import { useAtsScan } from './useAtsScan';

const SECTION_LABELS: Record<ResumeSection, string> = {
  experiencia: 'Experiência',
  projetos: 'Projetos',
  competencias: 'Competências',
  formacao: 'Formação',
  cursos: 'Cursos',
  resumo: 'Resumo',
  idiomas: 'Idiomas',
  outro: 'Outra seção',
  topo: 'Topo',
};

const FORMAT_LABELS = { pdf: 'PDF', docx: 'Word (.docx)', odt: '.odt', txt: 'texto', doc: '.doc' };

const pt = (n: number) => String(n).replace('.', ',');

function ScoreHead({ report }: { report: AtsReport }) {
  return (
    <section className="ats-score" aria-label="Pontuação de ATS">
      <div className="ats-total">
        <strong>{report.pontuacao}</strong>
        <span className="muted">de 100</span>
        <span className="ats-band" data-band={report.faixa}>
          {report.faixa}
        </span>
      </div>
      <ul className="ats-groups">
        {report.grupos.map((g) => (
          <li key={g.id}>
            <span className="ats-group-id">{g.id}</span>
            <span className="ats-group-name">{g.nome}</span>
            <span className="ats-group-score">
              {pt(g.nota)}/{g.peso}
            </span>
            <span className="progress" aria-hidden>
              <span style={{ width: `${(g.nota / g.peso) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CriteriaTable({ report }: { report: AtsReport }) {
  return (
    <div className="table-wrap ats-table">
      <table className="table">
        <thead>
          <tr>
            <th>Critério</th>
            <th>Nota</th>
            <th>Peso</th>
            <th>Problema encontrado</th>
            <th>Como corrigir</th>
          </tr>
        </thead>
        {report.grupos.map((g) => (
          <tbody key={g.id}>
            <tr className="ats-group-row">
              <th colSpan={5} scope="colgroup">
                {g.id} · {g.nome}{' '}
                <span className="muted">
                  {pt(g.nota)} de {g.peso}
                </span>
              </th>
            </tr>
            {report.criterios
              .filter((c) => c.grupo === g.id)
              .map((c) => (
                <tr key={c.criterio} data-lost={c.nota < c.peso || undefined}>
                  <td className="cell-main">{c.criterio}</td>
                  <td className="ats-num">{pt(c.nota)}</td>
                  <td className="ats-num muted">{c.peso}</td>
                  <td>
                    {c.problema ?? (
                      <span className="ats-ok">
                        <Check size={13} aria-hidden /> Sem problema
                      </span>
                    )}
                  </td>
                  <td className="muted">{c.correcao ?? '—'}</td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function RobotView({ text, report }: { text: string; report: AtsReport }) {
  const lines = robotView(text);
  const { leitura } = report;
  return (
    <div className="ats-robot-wrap">
      <p className="field-hint">
        Lido como {FORMAT_LABELS[leitura.formato]}
        {leitura.paginas !== null &&
          ` · ${leitura.paginas} ${leitura.paginas === 1 ? 'página' : 'páginas'}`}
        {` · ${leitura.colunas === 1 ? '1 coluna' : `${leitura.colunas} colunas`}`}
        {leitura.fonte !== null && ` · fonte do texto ${pt(leitura.fonte)} pt`}
        {` · ${report.secoes.length} seções encontradas`}. E-mail e telefone aparecem escondidos.
      </p>
      {lines.length === 0 ? (
        <p className="notice notice-danger">
          O robô não leu nenhum texto neste arquivo. Para ele, o currículo está em branco.
        </p>
      ) : (
        <ol className="ats-robot" aria-label="Texto como o ATS lê">
          {lines.map((line, i) => (
            <li key={i} data-section={line.secao}>
              {line.secao && <span className="ats-robot-tag">{SECTION_LABELS[line.secao]}</span>}
              {line.texto}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ReadingCard({ report }: { report: AtsReport }) {
  const { leitura, secoes } = report;
  const rows: [string, string][] = [
    ['Formato', FORMAT_LABELS[leitura.formato]],
    ['Páginas', leitura.paginas === null ? '—' : String(leitura.paginas)],
    ['Colunas', String(leitura.colunas)],
    ['Fonte do texto', leitura.fonte === null ? '—' : `${pt(leitura.fonte)} pt`],
    ['Caracteres lidos', leitura.caracteres.toLocaleString('pt-BR')],
  ];
  const found = new Set(secoes.map((s) => s.tipo));
  const expected: ResumeSection[] = [
    'resumo',
    'competencias',
    'experiencia',
    'projetos',
    'formacao',
    'idiomas',
  ];
  return (
    <section className="ats-card">
      <h2 className="ats-card-title">Leitura do arquivo</h2>
      <dl className="ats-facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="ats-card-subtitle">Seções</h3>
      <ul className="ats-tags" aria-label="Seções padrão">
        {expected.map((tipo) => (
          <li key={tipo} data-ok={found.has(tipo)}>
            {found.has(tipo) ? <Check size={12} aria-hidden /> : <Minus size={12} aria-hidden />}
            {SECTION_LABELS[tipo]}
            <span className="sr-only">
              {found.has(tipo) ? ' (encontrada)' : ' (não encontrada)'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SkillsCard({ report }: { report: AtsReport }) {
  const used = report.tecnologias.filter((t) => t.nota === 1);
  const listed = report.tecnologias.filter((t) => t.nota < 1);
  if (report.tecnologias.length === 0) return null;
  return (
    <section className="ats-card">
      <h2 className="ats-card-title">Tecnologias encontradas</h2>
      {used.length > 0 && (
        <>
          <h3 className="ats-card-subtitle">Em uso (experiência ou projeto)</h3>
          <ul className="ats-tags" aria-label="Tecnologias em uso">
            {used.map((t) => (
              <li key={t.item} data-ok>
                {t.item}
              </li>
            ))}
          </ul>
        </>
      )}
      {listed.length > 0 && (
        <>
          <h3 className="ats-card-subtitle">Só na lista</h3>
          <ul className="ats-tags" aria-label="Tecnologias só na lista">
            {listed.map((t) => (
              <li key={t.item} data-ok="partial" title={t.falta}>
                {t.item}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function JobCompare({
  text,
  jobs,
  onCompare,
}: {
  text: string;
  jobs: Application[];
  onCompare: (job: AtsJobComparison | undefined) => void;
}) {
  const id = useId();
  const [jobId, setJobId] = useState('');
  const job = jobs.find((j) => j.id === jobId);
  const match = job?.jobDescription ? resumeMatch(job.jobDescription, text) : null;

  const choose = (value: string) => {
    setJobId(value);
    const next = jobs.find((j) => j.id === value);
    const m = next?.jobDescription ? resumeMatch(next.jobDescription, text) : null;
    onCompare(
      next && m
        ? {
            empresa: next.company,
            cargo: next.role,
            percentual: m.percentual,
            faixa: m.faixa,
            naoEncontradas: m.faltando,
          }
        : undefined,
    );
  };

  if (jobs.length === 0) {
    return (
      <p className="field-hint">
        Para ver também a aderência a uma vaga, cole a descrição dela numa candidatura.
      </p>
    );
  }
  return (
    <section className="ats-job" aria-label="Comparar com uma vaga">
      <label htmlFor={id} className="match-label">
        Comparar com uma vaga (não muda a nota de ATS)
      </label>
      <select id={id} className="input" value={jobId} onChange={(e) => choose(e.target.value)}>
        <option value="">Nenhuma vaga</option>
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.company} — {j.role}
          </option>
        ))}
      </select>
      {match && (
        <div className="ats-job-result">
          {match.percentual === null ? (
            <span className="muted">A descrição desta vaga não cita tecnologias conhecidas.</span>
          ) : (
            <span>
              Aderência <strong>{match.percentual}%</strong>{' '}
              <span className="match-band" data-band={match.faixa}>
                {match.faixa}
              </span>
            </span>
          )}
          {match.faltando.length > 0 && (
            <span className="field-hint">
              Não encontradas no currículo: {match.faltando.join(', ')}. Só inclua o que você
              realmente fez.
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function AtsView({ resume }: { resume: Resume }) {
  const { applications } = useData();
  const toast = useToast();
  const scan = useAtsScan(resume.id);
  const [tab, setTab] = useState<'analysis' | 'robot'>('analysis');
  const [job, setJob] = useState<AtsJobComparison>();
  const jobs = applications.filter((a) => a.jobDescription?.trim());
  const text = scan.input?.text ?? '';

  const copy = async () => {
    if (!scan.report) return;
    const ok = await copyToClipboard(atsReportJson(scan.report, job));
    toast(ok ? 'Análise copiada em JSON' : 'Não foi possível copiar');
  };

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Candidaturas', to: '/candidaturas', icon: <Briefcase size={14} aria-hidden /> },
          { label: 'Currículos', to: '/curriculos' },
          { label: `${resume.name} · ATS` },
        ]}
        actions={
          <>
            <button type="button" className="btn" onClick={scan.rescan} disabled={scan.reading}>
              <RefreshCw size={14} aria-hidden />
              Analisar de novo
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void copy()}
              disabled={!scan.report}
            >
              <Braces size={14} aria-hidden />
              Copiar análise (JSON)
            </button>
          </>
        }
      />
      <div className="content ats">
        <header className="ats-head">
          <span className="lesson-kicker">
            <ScanSearch size={13} aria-hidden /> Scanner de ATS
          </span>
          <h1>{resume.name}</h1>
          <p className="page-intro">
            O quanto um sistema de triagem consegue ler este arquivo, sem olhar vaga. Tudo é
            analisado no aparelho; nada sai daqui.
          </p>
        </header>

        {scan.reading && (
          <p className="field-hint" role="status">
            Lendo o arquivo como um ATS…
          </p>
        )}
        {scan.error && (
          <p className="notice notice-danger" role="alert">
            {scan.error}
          </p>
        )}

        {scan.report && (
          <div className="ats-layout">
            <div className="ats-main">
              <ScoreHead report={scan.report} />

              <div className="toggle ats-tabs" role="tablist" aria-label="Resultado">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'analysis'}
                  onClick={() => setTab('analysis')}
                >
                  Análise
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'robot'}
                  onClick={() => setTab('robot')}
                >
                  Visão do robô
                </button>
              </div>

              {tab === 'analysis' ? (
                <div role="tabpanel" aria-label="Análise">
                  {scan.report.correcoesRapidas.length > 0 && (
                    <section className="ats-fixes">
                      <h2 className="section-title">Correções rápidas</h2>
                      <ol>
                        {scan.report.correcoesRapidas.map((fix) => (
                          <li key={fix.texto}>
                            <span className="ats-gain">+{pt(fix.ganho)}</span>
                            {fix.texto}
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                  <h2 className="section-title">Critérios</h2>
                  <CriteriaTable report={scan.report} />
                  <p className="field-hint">
                    O scanner só aponta formato e leitura: ele não reescreve nem inventa nada. Use
                    as sugestões de texto só se forem verdade.
                  </p>
                </div>
              ) : (
                <div role="tabpanel" aria-label="Visão do robô">
                  <RobotView text={text} report={scan.report} />
                </div>
              )}
            </div>
            <aside className="ats-side" aria-label="Detalhes da leitura">
              <section className="ats-card">
                <h2 className="ats-card-title">Vaga</h2>
                <JobCompare text={text} jobs={jobs} onCompare={setJob} />
              </section>
              <ReadingCard report={scan.report} />
              <SkillsCard report={scan.report} />
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

/** Scanner de ATS de uma versão do currículo. */
export function ResumeAtsPage() {
  const { resumeId } = useParams();
  const { resumes, ready } = useData();
  if (!ready) return null;
  const resume = resumes.find((r) => r.id === resumeId);
  if (!resume) return <Navigate to="/curriculos" replace />;
  return <AtsView resume={resume} />;
}
