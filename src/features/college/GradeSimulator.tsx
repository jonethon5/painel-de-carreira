import { Calculator, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { DEFAULT_PASSING_GRADE, gradeSimulation } from '../../domain/gradeSimulation';
import type { Assessment } from '../../domain/types';
import { formatGrade } from './presentation';

interface GradeSimulatorProps {
  assessments: Assessment[];
  /** Média para passar, dos dados do curso. */
  passing?: number;
  onEditPassing: () => void;
}

/** "Quanto preciso tirar para passar?" com notas de teste que não são salvas. */
export function GradeSimulator({ assessments, passing, onEditPassing }: GradeSimulatorProps) {
  const target = passing ?? DEFAULT_PASSING_GRADE;
  const [simulated, setSimulated] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const sim = gradeSimulation(assessments, target, simulated);

  const setDraft = (id: string, value: string) => {
    setDrafts((d) => ({ ...d, [id]: value }));
    const n = Number(value.replace(',', '.'));
    setSimulated((s) => {
      const next = { ...s };
      if (value.trim() === '' || !Number.isFinite(n)) delete next[id];
      else next[id] = Math.min(100, Math.max(0, n));
      return next;
    });
  };
  const reset = () => {
    setDrafts({});
    setSimulated({});
  };

  const missing = sim.counted.filter((a) => a.grade === undefined && simulated[a.id] === undefined);
  const missingNames = missing.map((a) => `${a.title} (${formatGrade(a.weight ?? 0)}%)`).join(', ');

  return (
    <section className="college-section">
      <div className="college-section-head">
        <h2 className="section-title">Quanto preciso tirar?</h2>
        {Object.keys(simulated).length > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>
            <RotateCcw size={14} aria-hidden />
            Limpar simulação
          </button>
        )}
      </div>

      {sim.status === 'no_weights' ? (
        <p className="college-empty">
          Cadastre o peso de cada avaliação (ex.: APOL 15%, prova objetiva 30%) para simular a
          média.
        </p>
      ) : (
        <div className="simulator">
          <table className="table simulator-table">
            <thead>
              <tr>
                <th scope="col">Avaliação</th>
                <th scope="col" className="cell-num">
                  Peso
                </th>
                <th scope="col" className="cell-num">
                  Nota
                </th>
              </tr>
            </thead>
            <tbody>
              {sim.counted.map((item) => (
                <tr key={item.id}>
                  <td>{item.title}</td>
                  <td className="cell-num">{formatGrade(item.weight ?? 0)}%</td>
                  <td className="cell-num">
                    {item.grade !== undefined ? (
                      <strong>{formatGrade(item.grade)}</strong>
                    ) : (
                      <input
                        className="input simulator-input"
                        inputMode="decimal"
                        placeholder="simular"
                        aria-label={`Nota simulada de ${item.title}`}
                        value={drafts[item.id] ?? ''}
                        maxLength={5}
                        onChange={(e) => setDraft(item.id, e.target.value)}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={`simulator-result is-${sim.status}`} role="status">
            <Calculator size={18} aria-hidden />
            <p>
              {Object.keys(simulated).length > 0 && 'Com as notas simuladas: '}
              {resultText(sim.status, sim, target, missingNames)}
            </p>
          </div>

          <p className="side-hint">
            Regra usada: média ponderada pelos pesos, no mínimo {formatGrade(target)}. 2ª chamada,
            exame e recuperação ficam fora (são outra etapa).{' '}
            {sim.totalWeight !== 100 && (
              <>
                Os pesos cadastrados somam {formatGrade(sim.totalWeight)}%: falta o peso de alguma
                avaliação ou trabalho?{' '}
              </>
            )}
            <button type="button" className="link-btn" onClick={onEditPassing}>
              Mudar a média mínima
            </button>{' '}
            (confira em Simular Notas, no AVA).
          </p>
        </div>
      )}
    </section>
  );
}

function resultText(
  status: ReturnType<typeof gradeSimulation>['status'],
  sim: ReturnType<typeof gradeSimulation>,
  target: number,
  missingNames: string,
): string {
  const t = formatGrade(target);
  switch (status) {
    case 'secured':
      return `Você já chega na média ${t}, mesmo se tirar 0 no que falta (${missingNames}).`;
    case 'reachable':
      return `Para fechar a média ${t}, você precisa de média ${formatGrade(sim.needed ?? 0)} em: ${missingNames}.`;
    case 'impossible':
      return `Nem com 100 no que falta a média chega em ${t} (no máximo ${formatGrade(sim.best ?? 0)}). Fique de olho no exame.`;
    case 'passed':
      return `Média ${formatGrade(sim.current ?? 0)}: acima de ${t}.`;
    case 'failed':
      return `Média ${formatGrade(sim.current ?? 0)}: abaixo de ${t}. Veja o exame ou a recuperação.`;
    default:
      return '';
  }
}
