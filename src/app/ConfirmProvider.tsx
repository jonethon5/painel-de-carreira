import { useCallback, useState, type ReactNode } from 'react';
import { Modal } from '../components/Modal';
import { ConfirmContext, type ConfirmOptions } from './contexts';

interface Pending extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const finish = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={pending !== null}
        title={pending?.title ?? ''}
        onClose={() => finish(false)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => finish(false)}>
              {pending?.cancelLabel ?? 'Cancelar'}
            </button>
            <button
              type="button"
              autoFocus
              className={pending?.destructive ? 'btn btn-danger' : 'btn btn-primary'}
              onClick={() => finish(true)}
            >
              {pending?.confirmLabel ?? 'Confirmar'}
            </button>
          </>
        }
      >
        {pending?.message && <p>{pending.message}</p>}
      </Modal>
    </ConfirmContext.Provider>
  );
}
