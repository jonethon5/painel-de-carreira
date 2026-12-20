import { useState } from 'react';
import { TextField } from '../../components/fields';
import { parseNumber } from '../../components/formUtils';
import { Modal } from '../../components/Modal';
import type { Assessment } from '../../domain/types';

interface SubmitDialogProps {
  item: Assessment | null;
  today: string;
  onClose: () => void;
  onConfirm: (item: Assessment, submittedDate: string, grade?: number) => Promise<void>;
}

/** Marca uma avaliação ou trabalho como entregue, com a nota se já saiu. */
export function SubmitDialog({ item, today, onClose, onConfirm }: SubmitDialogProps) {
  if (!item) return null;
  return (
    <SubmitDialogContent
      key={item.id}
      item={item}
      today={today}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function SubmitDialogContent({
  item,
  today,
  onClose,
  onConfirm,
}: SubmitDialogProps & { item: Assessment }) {
  const [date, setDate] = useState(today);
  const [grade, setGrade] = useState('');
  const [errors, setErrors] = useState<{ date?: string; grade?: string }>({});
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    const value = parseNumber(grade);
    const next: typeof errors = {};
    if (!date) next.date = 'Informe a data';
    if (value !== undefined && (Number.isNaN(value) || value < 0 || value > 100)) {
      next.grade = 'A nota vai de 0 a 100';
    }
    if (next.date || next.grade) {
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      await onConfirm(item, date, value);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={item.kind === 'exam' ? 'Marcar como feita' : 'Marcar como entregue'}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void confirm()}
          >
            Confirmar
          </button>
        </>
      }
    >
      <p className="muted">{item.title}</p>
      <div className="form-row">
        <TextField
          label={item.kind === 'exam' ? 'Feita em' : 'Entregue em'}
          type="date"
          value={date}
          max={today}
          onChange={(value) => {
            setDate(value);
            setErrors((e) => ({ ...e, date: undefined }));
          }}
          error={errors.date}
        />
        <TextField
          label="Nota (se já saiu)"
          inputMode="decimal"
          value={grade}
          placeholder="0 a 100"
          onChange={(value) => {
            setGrade(value);
            setErrors((e) => ({ ...e, grade: undefined }));
          }}
          error={errors.grade}
          autoComplete="off"
        />
      </div>
    </Modal>
  );
}
