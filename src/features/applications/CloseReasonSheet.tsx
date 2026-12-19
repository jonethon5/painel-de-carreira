import { useId, useState } from 'react';
import { SelectField } from '../../components/fields';
import { Sheet } from '../../components/Sheet';
import { CLOSE_REASON_LABELS, CLOSE_REASONS, type CloseReason } from '../../domain/enums';

interface CloseReasonSheetProps {
  open: boolean;
  company?: string;
  onCancel: () => void;
  onConfirm: (reason: CloseReason) => void;
}

/** Pergunta o motivo ao mover uma candidatura para Encerrada. */
export function CloseReasonSheet({ open, company, onCancel, onConfirm }: CloseReasonSheetProps) {
  const formId = useId();
  const [reason, setReason] = useState<CloseReason | ''>('');
  const [error, setError] = useState('');

  const close = () => {
    setReason('');
    setError('');
    onCancel();
  };

  return (
    <Sheet
      open={open}
      title="Encerrar candidatura"
      onClose={close}
      primary={{ label: 'Encerrar', form: formId }}
    >
      <form
        id={formId}
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault();
          if (!reason) {
            setError('Escolha um motivo');
            return;
          }
          setReason('');
          setError('');
          onConfirm(reason);
        }}
      >
        {company && (
          <p className="page-subtitle">Por que a candidatura em {company} foi encerrada?</p>
        )}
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
      </form>
    </Sheet>
  );
}
