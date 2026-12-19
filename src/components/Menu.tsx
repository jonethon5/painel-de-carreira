import { Check, MoreHorizontal } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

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

const GAP = 4;
const MARGIN = 8;

/**
 * Menu de ações acessível: abre com clique ou teclado, navega com setas, fecha com Esc.
 * A lista é desenhada fora do fluxo (portal, posição fixa), então nunca é cortada
 * por colunas ou tabelas com rolagem; abre para cima quando falta espaço embaixo.
 */
export function Menu({
  label,
  items,
  trigger,
  triggerClassName,
  triggerProps,
  align = 'end',
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  // Onde desenhar a lista: dentro do <dialog> aberto (camada de cima) ou no body.
  const [container, setContainer] = useState<HTMLElement | null>(null);

  // Calcula a posição a partir do botão, já com o tamanho real da lista.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = buttonRef.current;
      const list = listRef.current;
      if (!button || !list) return;
      const rect = button.getBoundingClientRect();
      const width = list.offsetWidth;
      const height = list.offsetHeight;
      const spaceBelow = window.innerHeight - rect.bottom - MARGIN;
      const spaceAbove = rect.top - MARGIN;
      const openUp = height + GAP > spaceBelow && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, (openUp ? spaceAbove : spaceBelow) - GAP);
      let left = align === 'end' ? rect.right - width : rect.left;
      left = Math.min(Math.max(MARGIN, left), window.innerWidth - width - MARGIN);
      setPosition({
        position: 'fixed',
        left,
        top: openUp
          ? Math.max(MARGIN, rect.top - GAP - Math.min(height, maxHeight))
          : rect.bottom + GAP,
        maxHeight,
        transformOrigin: `${align === 'end' ? 'right' : 'left'} ${openUp ? 'bottom' : 'top'}`,
      });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, align, items.length]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!listRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    // Rolar a página fecha o menu (ele ficaria solto na tela).
    const onScroll = (event: Event) => {
      if (!listRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  // Foco no primeiro item só depois de posicionada: elemento invisível não recebe foco.
  const placed = position.position === 'fixed';
  useEffect(() => {
    if (!open || !placed) return;
    listRef.current
      ?.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')
      ?.focus({ preventScroll: true });
  }, [open, placed]);

  const close = (refocus = true) => {
    setOpen(false);
    setPosition({ visibility: 'hidden' });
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
    <div className="menu">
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
          if (open) close(false);
          else {
            setPosition({ visibility: 'hidden' });
            setContainer(event.currentTarget.closest('dialog') ?? document.body);
            setOpen(true);
          }
        }}
        onPointerDown={(event) => event.stopPropagation()}
        {...triggerProps}
      >
        {trigger ?? <MoreHorizontal size={16} aria-hidden />}
      </button>
      {open &&
        container &&
        createPortal(
          <div
            ref={listRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className="menu-list"
            style={position}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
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
          </div>,
          container,
        )}
    </div>
  );
}
