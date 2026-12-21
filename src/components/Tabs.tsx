import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** Contador discreto ao lado do nome (ex.: "2/4"). */
  badge?: string;
  /** Texto do contador para leitores de tela (ex.: "1 de 4 fases concluídas"). */
  badgeLabel?: string;
}

interface TabsProps<T extends string> {
  /** Prefixo dos ids: a aba é `${idPrefix}-tab-${id}` e o painel `${idPrefix}-panel-${id}`. */
  idPrefix: string;
  label: string;
  tabs: readonly TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  /** Classe extra (ex.: abas no meio de uma página, sem o recuo do modal). */
  className?: string;
}

const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
const tabPanelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * Conteúdo de uma aba. Fica montado mesmo escondido, para não perder o que
 * está aberto ou digitado ao trocar de aba.
 */
export function TabPanel({
  idPrefix,
  id,
  active,
  className,
  children,
}: {
  idPrefix: string;
  id: string;
  active: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={tabPanelId(idPrefix, id)}
      aria-labelledby={tabId(idPrefix, id)}
      hidden={!active}
      className={className}
    >
      {children}
    </div>
  );
}

/** Abas no padrão WAI-ARIA: setas, Home e End trocam de aba; Tab vai para o conteúdo. */
export function Tabs<T extends string>({
  idPrefix,
  label,
  tabs,
  active,
  onChange,
  className,
}: TabsProps<T>) {
  const refs = useRef(new Map<string, HTMLButtonElement>());

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((t) => t.id === active);
    const last = tabs.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1;
    const tab = tabs[next];
    if (!tab) return;
    event.preventDefault();
    onChange(tab.id);
    refs.current.get(tab.id)?.focus();
  };

  return (
    <div
      className={className ? `tabs ${className}` : 'tabs'}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              if (el) refs.current.set(tab.id, el);
              else refs.current.delete(tab.id);
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.id)}
            aria-selected={selected}
            aria-controls={tabPanelId(idPrefix, tab.id)}
            tabIndex={selected ? 0 : -1}
            className="tab"
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.badge && (
              <span className="tab-badge" aria-label={tab.badgeLabel}>
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
