import { useState } from 'react';
import { SelectField } from '../../components/fields';
import { Modal } from '../../components/Modal';
import { CLOSE_REASON_LABELS, CLOSE_REASONS, type CloseReason } from '../../domain/enums';

interface CloseReasonDialogProps {
  open: boolean;
  company?: string;
  onCancel: () => void;
  onConfirm: (reason: CloseReason) => void;
}

/** Pergunta o motivo ao mover uma candidatura para Encerrada. */
export function CloseReasonDialog({ open, company, onCancel, onConfirm }: CloseReasonDialogProps) {
  const [reason, setReason] = useState<CloseReason | ''>('');
  const [error, setError] = useState('');

  const reset = () => {
    setReason('');
    setError('');
  };

  const confirm = () => {
    if (!reason) {
      setError('Escolha um motivo');
      return;
    }
    reset();
    onConfirm(reason);
  };

  return (
    <Modal
      open={open}
      title="Encerrar candidatura"
      onClose={() => {
        reset();
        onCancel();
      }}
      actions={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => {
              reset();
              onCancel();
            }}
          >
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={confirm}>
            Encerrar
          </button>
        </>
      }
    >
      {company && <p>Por que a candidatura em {company} foi encerrada?</p>}
      <div style={{ marginTop: 12 }}>
        <SelectField
          label="Motivo"
          value={reason}
          placeholder="Escolha o motivo"
          onChange={(value) => {
            setReason(value);
            setError('');
          }}
          options={CLOSE_REASONS}
          labels={CLOSE_REASON_LABELS}
          error={error}
          autoFocus
        />
      </div>
    </Modal>
  );
}
