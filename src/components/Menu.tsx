import { Check, MoreHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  destructive?: boolean;
  /** Item marcável (filtros): mostra um check e não fecha o menu ao escolher. */
  checked?: boolean;
  /** Mostra um título de seção antes deste item. */
  section?: string;
  separatorBefore?: boolean;
}

interface MenuProps {
  label: string;
  items: MenuItem[];
  /** Conteúdo do botão. Padrão: ícone "…". */
  trigger?: ReactNode;
  triggerClassName?: string;
  triggerProps?: Record<string, string | boolean | undefined>;
  align?: 'start' | 'end';
}

/** Menu de ações acessível: abre com clique ou teclado, navega com setas, fecha com Esc. */
export function Menu({
  label,
  items,
  trigger,
  triggerClassName,
  triggerProps,
  align = 'end',
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    listRef.current
      ?.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')
      ?.focus();
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const nodes = [...(listRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const index = nodes.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      nodes[(index + 1) % nodes.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      nodes[(index - 1 + nodes.length) % nodes.length]?.focus();
    } else if (event.key === 'Tab') {
      close(false);
    }
  };

  return (
    <div className="menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={triggerClassName ?? 'icon-btn'}
        aria-label={trigger ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((v) => !v);
        }}
        onPointerDown={(event) => event.stopPropagation()}
        {...triggerProps}
      >
        {trigger ?? <MoreHorizontal size={16} aria-hidden />}
      </button>
      {open && (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="menu-list"
          data-align={align}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {items.map((item) => (
            <div key={item.label} role="none">
              {item.separatorBefore && <div className="menu-sep" role="separator" />}
              {item.section && (
                <div className="menu-label" role="presentation">
                  {item.section}
                </div>
              )}
              <button
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={item.checked}
                className={`menu-item${item.destructive ? ' destructive' : ''}`}
                aria-disabled={item.disabled || undefined}
                tabIndex={-1}
                onClick={(event) => {
                  event.stopPropagation();
                  if (item.disabled) return;
                  if (item.checked === undefined) close();
                  item.onSelect();
                }}
              >
                {item.icon}
                {item.label}
                {item.checked && <Check size={14} className="check-mark" aria-hidden />}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
