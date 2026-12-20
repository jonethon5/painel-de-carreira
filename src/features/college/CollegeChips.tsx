import { Check, Clock, Hourglass, XCircle } from 'lucide-react';
import {
  ASSESSMENT_STATE_LABELS,
  assessmentState,
  closesAt,
  deadlineTone,
  timeLeftLabel,
} from '../../domain/college';
import { formatDayMonth } from '../../domain/dates';
import { DISCIPLINE_STATUS_LABELS, type DisciplineStatus } from '../../domain/enums';
import type { Assessment } from '../../domain/types';
import { capitalize, TONE_CLASS } from './presentation';

/** Situação da avaliação; quando aberta, com a cor e o tempo até fechar. */
export function AssessmentStateChip({ item, now }: { item: Assessment; now: Date }) {
  const state = assessmentState(item, now);
  if (state === 'submitted') {
    return (
      <span className="chip chip-success">
        <Check size={12} aria-hidden />
        {item.kind === 'exam' ? 'Feita' : 'Entregue'}
      </span>
    );
  }
  if (state === 'expired') {
    return (
      <span className="chip chip-danger">
        <XCircle size={12} aria-hidden />
        Expirou sem entrega
      </span>
    );
  }
  if (state === 'upcoming') {
    return (
      <span className="chip">
        <Hourglass size={12} aria-hidden />
        {item.opensDate ? `Abre em ${formatDayMonth(item.opensDate)}` : 'Aguardando início'}
      </span>
    );
  }
  const closes = closesAt(item);
  if (state === 'open' && closes) {
    return (
      <span className={`chip ${TONE_CLASS[deadlineTone(closes, now)]}`}>
        <Clock size={12} aria-hidden />
        {capitalize(timeLeftLabel(item, now))}
      </span>
    );
  }
  return <span className="chip">{ASSESSMENT_STATE_LABELS[state]}</span>;
}

const STATUS_CLASS: Record<DisciplineStatus, string> = {
  in_progress: 'chip-accent',
  extended: 'chip-warning',
  upcoming: '',
  done: 'chip-success',
};

export function DisciplineStatusChip({ status }: { status: DisciplineStatus }) {
  return <span className={`chip ${STATUS_CLASS[status]}`}>{DISCIPLINE_STATUS_LABELS[status]}</span>;
}
