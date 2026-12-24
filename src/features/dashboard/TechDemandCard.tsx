import { BookOpen, Check, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import {
  demandStatus,
  techDemand,
  type DemandScope,
  type TechDemand,
} from '../../domain/techDemand';
import type { Gap, Track } from '../../domain/types';

/** Quantas aparecem antes de "Ver todas". */
const VISIBLE = 8;

/** "Node.js" e "Node", "TypeScript" e "Typescript" são a mesma coisa. */
const key = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9#+]/g, '')
    .replace(/js$/, '');

const vagas = (n: number) => `${n} ${n === 1 ? 'vaga' : 'vagas'}`;

/** As candidaturas que não entraram na conta, e por quê. */
function leftOut(withoutDescription: number, withoutTech: number): string {
  const parts: string[] = [];
  if (withoutDescription > 0) {
    parts.push(
      withoutDescription === 1
        ? '1 candidatura sem descrição da vaga'
        : `${withoutDescription} candidaturas sem descrição da vaga`,
    );
  }
  if (withoutTech > 0) {
    parts.push(
      withoutTech === 1
        ? '1 com descrição, mas sem nenhuma tecnologia reconhecida'
        : `${withoutTech} com descrição, mas sem nenhuma tecnologia reconhecida`,
    );
  }
  const total = withoutDescription + withoutTech;
  return `Ficaram de fora: ${parts.join(' e ')} (${total} no total).`;
}

/**
 * Ranking do que as vagas cadastradas pedem e o currículo ainda não mostra: para decidir o
 * que estudar (ou o que colocar no currículo).
 */
export function TechDemandCard() {
  const { applications, resumes, tracks, gaps } = useData();
  const [scope, setScope] = useState<DemandScope>('all');
  const [showAll, setShowAll] = useState(false);
  const report = useMemo(
    () => techDemand(applications, resumes, scope),
    [applications, resumes, scope],
  );
  const trackByKey = useMemo(() => new Map(tracks.map((t) => [key(t.name), t])), [tracks]);
  const openGapByKey = useMemo(
    () => new Map(gaps.filter((g) => !g.resolvedAt).map((g) => [key(g.title), g])),
    [gaps],
  );
  const open = applications.filter((a) => a.status !== 'closed').length;
  const visible = showAll ? report.gaps : report.gaps.slice(0, VISIBLE);
  const hasPartial = report.hasResume && report.gaps.some((t) => demandStatus(t) === 'parcial');

  return (
    <section className="dash-card tech-demand" aria-labelledby="tech-demand-title">
      <h2 className="dash-card-title" id="tech-demand-title">
        {report.hasResume
          ? 'O que as vagas pedem e falta no currículo'
          : 'O que as vagas mais pedem'}
        {report.jobs > 0 && <span className="muted">em {vagas(report.jobs)} analisadas</span>}
      </h2>

      <div className="tech-demand-scope" role="group" aria-label="Quais vagas contar">
        {(
          [
            ['all', `Todas (${applications.length})`],
            ['open', `Só as abertas (${open})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="pill"
            data-active={scope === value}
            aria-pressed={scope === value}
            onClick={() => setScope(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {report.jobs === 0 ? (
        <p className="muted tech-demand-empty">
          {report.withoutDescription > 0
            ? 'Cole a descrição das vagas nas candidaturas (campo "Descrição da vaga") para ver o que o mercado mais pede.'
            : 'Nenhuma candidatura aqui ainda.'}
        </p>
      ) : report.gaps.length === 0 ? (
        <p className="tech-demand-empty">
          <Check size={14} aria-hidden /> Seu currículo já mostra tudo o que essas vagas pedem.
        </p>
      ) : (
        <>
          <ol className="demand-list">
            {visible.map((tech, index) => (
              <DemandRow
                key={tech.name}
                rank={index + 1}
                tech={tech}
                total={report.jobs}
                showStatus={report.hasResume}
                track={trackByKey.get(key(tech.name))}
                gap={openGapByKey.get(key(tech.name))}
              />
            ))}
          </ol>
          {report.gaps.length > VISIBLE && (
            <button
              type="button"
              className="btn btn-ghost btn-sm tech-demand-more"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'Mostrar menos' : `Ver todas (${report.gaps.length})`}
            </button>
          )}
        </>
      )}

      {report.jobs > 0 && (
        <div className="dash-hint tech-demand-notes">
          {hasPartial && (
            <p>
              <strong>Parcial</strong>: está só em Habilidades. Mostrar num projeto ou numa
              experiência já conta inteiro.
            </p>
          )}
          {!report.hasResume && (
            <p>
              Para ver o que falta no seu currículo, envie ele em{' '}
              <Link to="/curriculos">Currículos</Link>.
            </p>
          )}
          {report.strengths.length > 0 && (
            <p>
              <strong>Você já mostra:</strong>{' '}
              {report.strengths
                .slice(0, 6)
                .map((t) => `${t.name} (${vagas(t.jobs)})`)
                .join(', ')}
              .
            </p>
          )}
          {(report.withoutDescription > 0 || report.withoutTech > 0) && (
            <p className="muted">{leftOut(report.withoutDescription, report.withoutTech)}</p>
          )}
        </div>
      )}
    </section>
  );
}

function DemandRow({
  rank,
  tech,
  total,
  showStatus,
  track,
  gap,
}: {
  rank: number;
  tech: TechDemand;
  total: number;
  showStatus: boolean;
  track: Track | undefined;
  gap: Gap | undefined;
}) {
  const { store } = useData();
  const toast = useToast();
  const status = demandStatus(tech);
  const share = tech.jobs / total;
  const detail = [
    `${tech.name}: pedido em ${tech.jobs} de ${vagas(total)}`,
    tech.required > 0 ? `exigido em ${tech.required}` : 'só como desejável',
    showStatus && tech.missing > 0 ? `falta em ${tech.missing}` : '',
    showStatus && tech.partial > 0 ? `parcial em ${tech.partial}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const addGap = async () => {
    await store.gaps.create({
      title: tech.name,
      context: `Pedido em ${tech.jobs} de ${vagas(total)}${
        tech.required > 0 ? ` (exigido em ${tech.required})` : ''
      }. Veio do ranking do Início.`,
    });
    toast(`${tech.name} anotado nas lacunas`);
  };

  return (
    <li title={detail}>
      <span className="demand-rank">{rank}</span>
      <span className="demand-name">
        <strong>{tech.name}</strong>
        {showStatus && (
          <span className={status === 'falta' ? 'chip chip-danger' : 'chip chip-warning'}>
            {status === 'falta' ? 'Falta' : 'Parcial'}
          </span>
        )}
      </span>
      <span className="funnel-track" aria-hidden>
        <span style={{ width: `${Math.max(4, share * 100)}%` }} />
      </span>
      <span className="demand-value">
        {tech.jobs} de {total}
        <span className="muted">
          {' '}
          · {tech.required > 0 ? `exigido em ${tech.required}` : 'desejável'}
        </span>
      </span>
      <span className="demand-action">
        {track ? (
          <Link
            to={`/aprendizado/trilha/${track.id}`}
            className="btn btn-ghost btn-sm"
            aria-label={`Abrir a trilha ${track.name}`}
          >
            <BookOpen size={13} aria-hidden />
            Trilha
          </Link>
        ) : gap ? (
          <Link
            to="/aprendizado/lacunas"
            className="btn btn-ghost btn-sm"
            aria-label={`${tech.name} já está nas lacunas`}
          >
            <Check size={13} aria-hidden />
            Nas lacunas
          </Link>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="Anotar como lacuna de estudo"
            aria-label={`Anotar ${tech.name} como lacuna`}
            onClick={() => void addGap()}
          >
            <Plus size={13} aria-hidden />
            Lacuna
          </button>
        )}
      </span>
    </li>
  );
}
