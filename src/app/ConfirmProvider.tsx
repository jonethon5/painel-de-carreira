import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmContext, type ConfirmOptions } from './contexts';

interface Pending extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (pending && dialog && !dialog.open) dialog.showModal();
  }, [pending]);

  const finish = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
    dialogRef.current?.close();
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <dialog
          ref={dialogRef}
          className="alert"
          aria-labelledby="confirm-title"
          aria-describedby={pending.message ? 'confirm-message' : undefined}
          onCancel={(event) => {
            event.preventDefault();
            finish(false);
          }}
        >
          <div className="alert-body">
            <h2 id="confirm-title">{pending.title}</h2>
            {pending.message && <p id="confirm-message">{pending.message}</p>}
          </div>
          <div className="alert-actions">
            <button type="button" onClick={() => finish(false)}>
              {pending.cancelLabel ?? 'Cancelar'}
            </button>
            <button
              type="button"
              autoFocus
              className={pending.destructive ? 'strong destructive' : 'strong'}
              onClick={() => finish(true)}
            >
              {pending.confirmLabel ?? 'Confirmar'}
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}
