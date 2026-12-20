import { CalendarRange, Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { TextField } from '../../components/fields';
import { Menu, type MenuItem } from '../../components/Menu';
import { Modal } from '../../components/Modal';
import {
  MAX_PERIOD_DAYS,
  PERIOD_LABELS,
  PERIOD_PRESETS,
  type Period,
  periodLabel,
  type PeriodPreset,
} from '../../domain/dashboard';
import { daysBetween } from '../../domain/dates';

interface PeriodPickerProps {
  period: Period;
  today: string;
  onChange: (preset: PeriodPreset, custom?: { start: string; end: string }) => void;
}

/** Filtro de período: atalhos (hoje, ontem, 7 a 90 dias) ou um intervalo escolhido. */
export function PeriodPicker({ period, today, onChange }: PeriodPickerProps) {
  const [choosing, setChoosing] = useState(false);
  const [start, setStart] = useState(period.start);
  const [end, setEnd] = useState(period.end);
  const [error, setError] = useState('');

  const items: MenuItem[] = [
    ...PERIOD_PRESETS.map((preset) => ({
      label: PERIOD_LABELS[preset],
      icon: period.preset === preset ? <Check size={14} /> : <span className="menu-icon-space" />,
      onSelect: () => onChange(preset),
    })),
    {
      label: 'Escolher datas…',
      icon: period.preset === 'custom' ? <Check size={14} /> : <span className="menu-icon-space" />,
      separatorBefore: true,
      onSelect: () => {
        setStart(period.start);
        setEnd(period.end);
        setError('');
        setChoosing(true);
      },
    },
  ];

  const apply = () => {
    if (!start || !end) {
      setError('Escolha as duas datas');
      return;
    }
    if (Math.abs(daysBetween(start, end)) >= MAX_PERIOD_DAYS) {
      setError('Escolha no máximo um ano');
      return;
    }
    const [from, to] = [start, end].sort() as [string, string];
    onChange('custom', { start: from, end: to });
    setChoosing(false);
  };

  return (
    <>
      <Menu
        label="Período"
        items={items}
        align="start"
        triggerClassName="btn period-btn"
        trigger={
          <>
            <CalendarRange size={15} aria-hidden />
            {periodLabel(period)}
            <ChevronDown size={14} aria-hidden />
          </>
        }
      />
      <Modal
        open={choosing}
        title="Escolher período"
        onClose={() => setChoosing(false)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setChoosing(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={apply}>
              Aplicar
            </button>
          </>
        }
      >
        <div className="form-row period-form">
          <TextField
            label="De"
            type="date"
            value={start}
            max={today}
            onChange={(value) => {
              setStart(value);
              setError('');
            }}
            error={error}
          />
          <TextField
            label="Até"
            type="date"
            value={end}
            max={today}
            onChange={(value) => {
              setEnd(value);
              setError('');
            }}
          />
        </div>
      </Modal>
    </>
  );
}
