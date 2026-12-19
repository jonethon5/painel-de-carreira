import { useId, useState, type FormEvent } from 'react';
import type { CSSProperties } from 'react';
import { TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Modal } from '../../components/Modal';
import { TRACK_COLOR_LABELS, TRACK_COLORS, type TrackColor } from '../../domain/enums';
import { DEFAULT_COMPARE_WITH } from '../../domain/learning';
import { trackFieldsSchema } from '../../domain/schemas';
import type { Track, TrackFields } from '../../domain/types';
import { trackColor } from './presentation';

interface TrackDialogProps {
  open: boolean;
  track?: Track;
  onClose: () => void;
  onSubmit: (fields: TrackFields) => Promise<void>;
}

export function TrackDialog(props: TrackDialogProps) {
  if (!props.open) return null;
  return <TrackDialogContent key={props.track?.id ?? 'new'} {...props} />;
}

function TrackDialogContent({ track, onClose, onSubmit }: TrackDialogProps) {
  const formId = useId();
  const [name, setName] = useState(track?.name ?? '');
  const [color, setColor] = useState<TrackColor>(track?.color ?? 'orange');
  const [compareWith, setCompareWith] = useState(track?.compareWith ?? '');
  const [description, setDescription] = useState(track?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = trackFieldsSchema.safeParse({
      name,
      color,
      compareWith: emptyToUndefined(compareWith),
      description: emptyToUndefined(description),
    });
    if (!result.success) {
      setErrors(issuesToErrors(result.error.issues));
      return;
    }
    setSaving(true);
    try {
      await onSubmit(result.data);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={track ? 'Editar trilha' : 'Nova trilha'}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={saving}>
            {track ? 'Salvar' : 'Criar trilha'}
          </button>
        </>
      }
    >
      <form id={formId} className="form-grid" onSubmit={submit} noValidate>
        <TextField
          label="Nome"
          autoFocus
          value={name}
          onChange={setName}
          error={errors.name}
          placeholder="Ex.: Java, SQL, Spring Boot"
          maxLength={60}
          autoComplete="off"
        />
        <fieldset className="swatches">
          <legend className="field-label">Cor</legend>
          {TRACK_COLORS.map((c) => (
            <label key={c} className="swatch" title={TRACK_COLOR_LABELS[c]}>
              <input
                type="radio"
                name="color"
                value={c}
                checked={color === c}
                onChange={() => setColor(c)}
              />
              <span style={{ '--dot': trackColor(c) } as CSSProperties} />
              <span className="sr-only">{TRACK_COLOR_LABELS[c]}</span>
            </label>
          ))}
        </fieldset>
        <TextField
          label="Comparar com"
          value={compareWith}
          onChange={setCompareWith}
          placeholder={DEFAULT_COMPARE_WITH}
          hint="A linguagem que você já sabe. Aparece nos exemplos lado a lado."
          maxLength={60}
        />
        <TextField
          label="Objetivo (opcional)"
          value={description}
          onChange={setDescription}
          placeholder="Ex.: chegar ao nível de vaga júnior back-end"
          maxLength={500}
        />
      </form>
    </Modal>
  );
}
