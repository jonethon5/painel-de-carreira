import { ChevronRight, ImagePlus, X } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Modal } from '../../components/Modal';
import { TRACK_COLOR_LABELS, TRACK_COLORS, type TrackColor } from '../../domain/enums';
import { trackFieldsSchema } from '../../domain/schemas';
import type { Track, TrackFields } from '../../domain/types';
import { trackColor } from './presentation';
import { TRACK_ICON_ACCEPT, imageToTrackIcon } from './trackIcon';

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
  const [icon, setIcon] = useState(track?.icon);
  const [iconError, setIconError] = useState('');
  const [showCompare, setShowCompare] = useState(Boolean(track?.compareWith));
  const fileRef = useRef<HTMLInputElement>(null);

  const pickIcon = async (file: File | undefined) => {
    if (!file) return;
    try {
      setIcon(await imageToTrackIcon(file));
      setIconError('');
    } catch (error) {
      setIconError(error instanceof Error ? error.message : 'Não foi possível ler a imagem.');
    }
  };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = trackFieldsSchema.safeParse({
      name,
      color,
      compareWith: showCompare ? emptyToUndefined(compareWith) : undefined,
      description: emptyToUndefined(description),
      icon,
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
        <div className="track-identity">
          <button
            type="button"
            className="icon-pick"
            onClick={() => fileRef.current?.click()}
            aria-label={icon ? 'Trocar ícone da trilha' : 'Enviar ícone da trilha'}
            style={{ '--track': trackColor(color) } as CSSProperties}
          >
            {icon ? <img src={icon} alt="" /> : <ImagePlus size={20} aria-hidden />}
          </button>
          <TextField
            label="Nome"
            autoFocus
            value={name}
            onChange={setName}
            error={errors.name}
            placeholder="Ex.: Java, SQL, React"
            maxLength={60}
            autoComplete="off"
          />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={TRACK_ICON_ACCEPT}
          hidden
          onChange={(e) => {
            void pickIcon(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {iconError && <span className="field-error">{iconError}</span>}
        {icon && (
          <button type="button" className="link-btn icon-remove" onClick={() => setIcon(undefined)}>
            <X size={12} aria-hidden /> Remover ícone
          </button>
        )}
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
          label="Objetivo (opcional)"
          value={description}
          onChange={setDescription}
          placeholder="Ex.: chegar ao nível de vaga júnior back-end"
          maxLength={500}
        />
        <button
          type="button"
          className="disclosure"
          aria-expanded={showCompare}
          onClick={() => setShowCompare((v) => !v)}
        >
          <ChevronRight size={14} aria-hidden />
          Comparar com uma linguagem que já sei (opcional)
        </button>
        {showCompare && (
          <TextField
            label="Comparar com"
            value={compareWith}
            onChange={setCompareWith}
            placeholder="Ex.: JavaScript / Node"
            hint="Os tópicos ganham um campo para o exemplo equivalente, lado a lado."
            maxLength={60}
          />
        )}
      </form>
    </Modal>
  );
}
