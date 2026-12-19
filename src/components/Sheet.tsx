import { useEffect, useId, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Botão da direita (ex.: Salvar). Com `form`, envia o formulário indicado. */
  primary?: { label: string; form?: string; onClick?: () => void; disabled?: boolean };
  closeLabel?: string;
}

/**
 * Folha modal no padrão iOS: Cancelar à esquerda, título no centro, ação à direita.
 * Usa <dialog>, que já prende o foco e fecha com Esc.
 */
export function Sheet({ open, title, onClose, children, primary, closeLabel }: SheetProps) {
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
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Clique no fundo escurecido (fora do conteúdo) fecha.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="sheet-header">
        <button type="button" className="btn btn-plain start" onClick={onClose}>
          {closeLabel ?? (primary ? 'Cancelar' : 'Fechar')}
        </button>
        <h2 id={titleId}>{title}</h2>
        {primary ? (
          <button
            type={primary.form ? 'submit' : 'button'}
            form={primary.form}
            className="btn btn-plain end"
            style={{ fontWeight: 700 }}
            disabled={primary.disabled}
            onClick={primary.onClick}
          >
            {primary.label}
          </button>
        ) : (
          <span />
        )}
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
