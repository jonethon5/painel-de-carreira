import { CalendarDays } from 'lucide-react';
import { useRef } from 'react';
import { addDaysToLocalDate, daysBetween, formatRelativeDay } from '../domain/dates';
import { Menu, type MenuItem } from './Menu';

interface DatePickProps {
  /** Nome para leitores de tela, ex.: "Estudar em". */
  label: string;
  value: string | undefined;
  today: string;
  onChange: (date: string | undefined) => void;
  /** Texto quando não há data. */
  emptyLabel: string;
  /** Mostra "Remover data" (com este texto). */
  clearLabel?: string;
  /** Destaca quando a data é hoje ou já passou. */
  highlightDue?: boolean;
}

const QUICK = [
  { label: 'Hoje', days: 0 },
  { label: 'Amanhã', days: 1 },
  { label: 'Daqui a 3 dias', days: 3 },
  { label: 'Daqui a 1 semana', days: 7 },
];

/** Escolha rápida de data: atalhos num menu e o calendário do navegador. */
export function DatePick({
  label,
  value,
  today,
  onChange,
  emptyLabel,
  clearLabel,
  highlightDue = false,
}: DatePickProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const due = highlightDue && value !== undefined && daysBetween(today, value) <= 0;

  const items: MenuItem[] = [
    ...QUICK.map(({ label: text, days }) => ({
      label: text,
      onSelect: () => onChange(addDaysToLocalDate(today, days)),
    })),
    {
      label: 'Escolher data…',
      separatorBefore: true,
      onSelect: () => {
        const input = inputRef.current;
        if (!input) return;
        try {
          input.showPicker();
        } catch {
          input.focus();
        }
      },
    },
    ...(value && clearLabel
      ? [{ label: clearLabel, separatorBefore: true, onSelect: () => onChange(undefined) }]
      : []),
  ];

  return (
    <span className="date-pick">
      <Menu
        label={label}
        align="start"
        triggerClassName={`date-pick-btn${due ? ' is-due' : ''}${value ? '' : ' is-empty'}`}
        triggerProps={{
          'aria-label': `${label}: ${value ? formatRelativeDay(value, today) : emptyLabel}. Mudar`,
        }}
        trigger={
          <>
            <CalendarDays size={12} aria-hidden />
            {value ? formatRelativeDay(value, today) : emptyLabel}
          </>
        }
        items={items}
      />
      <input
        ref={inputRef}
        type="date"
        className="date-pick-input"
        tabIndex={-1}
        aria-hidden
        value={value ?? ''}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </span>
  );
}
