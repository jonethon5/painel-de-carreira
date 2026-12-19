import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Menu } from './Menu';

interface FilterPillProps<T extends string> {
  /** Ex.: "Todas as fontes" quando nada está selecionado. */
  allLabel: string;
  /** Nome do filtro para leitores de tela. */
  name: string;
  icon: ReactNode;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T[];
  onChange: (selected: T[]) => void;
}

/** Pílula de filtro com seleção múltipla, como "Todas as fases ▾" do SystemApp. */
export function FilterPill<T extends string>({
  allLabel,
  name,
  icon,
  options,
  labels,
  selected,
  onChange,
}: FilterPillProps<T>) {
  const text =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? labels[selected[0] as T]
        : `${labels[selected[0] as T]} +${selected.length - 1}`;

  return (
    <Menu
      label={name}
      align="start"
      triggerClassName="pill"
      triggerProps={{ 'data-active': selected.length > 0, 'aria-label': `${name}: ${text}` }}
      trigger={
        <>
          {icon}
          {text}
          <ChevronDown size={13} aria-hidden />
        </>
      }
      items={[
        ...options.map((option) => ({
          label: labels[option],
          checked: selected.includes(option),
          onSelect: () =>
            onChange(
              selected.includes(option)
                ? selected.filter((s) => s !== option)
                : [...selected, option],
            ),
        })),
        ...(selected.length
          ? [{ label: 'Limpar filtro', onSelect: () => onChange([]), separatorBefore: true }]
          : []),
      ]}
    />
  );
}
