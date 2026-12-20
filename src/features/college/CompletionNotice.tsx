import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { formatFullDate } from '../../domain/dates';
import type { Discipline } from '../../domain/types';
import { useCollegeActions } from './useCollegeActions';

const STORAGE_KEY = 'painel-conclusao-dispensada';

function readDismissed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** "A disciplina terminou sem pendências. Marcar como concluída?" */
export function CompletionNotice({ disciplines }: { disciplines: Discipline[] }) {
  const actions = useCollegeActions();
  const [dismissed, setDismissed] = useState(readDismissed);
  const visible = disciplines.filter((d) => !dismissed.includes(d.id));
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...dismissed, id];
    setDismissed(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(-50)));
  };

  return (
    <>
      {visible.map((discipline) => (
        <div key={discipline.id} className="notice completion-notice" role="status">
          <CheckCircle2 size={16} aria-hidden />
          <p>
            <strong>{discipline.name}</strong>{' '}
            {discipline.endDate
              ? `terminou em ${formatFullDate(discipline.endDate)} e não tem pendências.`
              : 'não tem mais nada pendente.'}{' '}
            Marcar como concluída?
          </p>
          <div className="completion-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => void actions.completeDiscipline(discipline)}
            >
              Marcar como concluída
            </button>
            <button type="button" className="btn btn-sm" onClick={() => dismiss(discipline.id)}>
              Agora não
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
