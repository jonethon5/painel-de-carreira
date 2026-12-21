import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface PanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Botão principal do rodapé (ex.: Salvar). Com `form`, envia o formulário indicado. */
  primary?: { label: string; form?: string; onClick?: () => void; disabled?: boolean };
  /** Conteúdo à esquerda do rodapé (ex.: Excluir). */
  footerStart?: ReactNode;
  /** Faixa fixa logo abaixo do cabeçalho (ex.: abas). */
  subheader?: ReactNode;
  /** Janela larga no computador (formulários com abas). */
  wide?: boolean;
}

/**
 * Painel lateral de edição (desliza da direita; tela cheia no celular).
 * Usa <dialog>, que prende o foco e fecha com Esc.
 */
export function Panel({
  open,
  title,
  onClose,
  children,
  primary,
  footerStart,
  subheader,
  wide = false,
}: PanelProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className={wide ? 'panel panel-wide' : 'panel'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="panel-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}>
          <X size={16} aria-hidden />
        </button>
      </header>
      {subheader}
      <div className="panel-body">{children}</div>
      {(primary || footerStart) && (
        <footer className="panel-footer">
          {footerStart}
          <div className="end">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            {primary && (
              <button
                type={primary.form ? 'submit' : 'button'}
                form={primary.form}
                className="btn btn-primary"
                disabled={primary.disabled}
                onClick={primary.onClick}
              >
                {primary.label}
              </button>
            )}
          </div>
        </footer>
      )}
    </dialog>
  );
}
