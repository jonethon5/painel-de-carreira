import { useId, useMemo, useState, type FormEvent } from 'react';
import { useData } from '../../app/contexts';
import { SelectField, TextAreaField, TextField } from '../../components/fields';
import { emptyToUndefined, issuesToErrors } from '../../components/formUtils';
import { Panel } from '../../components/Panel';
import { toLocalDate } from '../../domain/dates';
import { mistakeFieldsSchema } from '../../domain/schemas';
import type { Mistake, MistakeFields } from '../../domain/types';

interface MistakeFormProps {
  open: boolean;
  mistake?: Mistake;
  defaults?: Partial<MistakeFields>;
  onClose: () => void;
  onSubmit: (fields: MistakeFields) => Promise<void>;
  onDelete?: () => void;
}

export function MistakeForm(props: MistakeFormProps) {
  if (!props.open) return null;
  return <MistakeFormContent key={props.mistake?.id ?? 'new'} {...props} />;
}

function MistakeFormContent({ mistake, defaults, onClose, onSubmit, onDelete }: MistakeFormProps) {
  const { tracks, topics } = useData();
  const formId = useId();
  const initial = { ...defaults, ...mistake };
  const [title, setTitle] = useState(initial.title ?? '');
  const [cause, setCause] = useState(initial.cause ?? '');
  const [fix, setFix] = useState(initial.fix ?? '');
  const [code, setCode] = useState(initial.code ?? '');
  const [date, setDate] = useState(initial.date ?? toLocalDate(new Date()));
  const [trackId, setTrackId] = useState(initial.trackId ?? '');
  const [topicId, setTopicId] = useState(initial.topicId ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const trackOptions = useMemo(() => {
    const sorted = [...tracks].sort((a, b) => a.order - b.order);
    return {
      ids: ['', ...sorted.map((t) => t.id)],
      labels: Object.fromEntries([['', 'Nenhuma'], ...sorted.map((t) => [t.id, t.name])]),
    };
  }, [tracks]);
  const topicOptions = useMemo(() => {
    const own = topics.filter((t) => t.trackId === trackId).sort((a, b) => a.order - b.order);
    return {
      ids: ['', ...own.map((t) => t.id)],
      labels: Object.fromEntries([['', 'Nenhum'], ...own.map((t) => [t.id, t.title])]),
    };
  }, [topics, trackId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = mistakeFieldsSchema.safeParse({
      title,
      cause: emptyToUndefined(cause),
      fix: emptyToUndefined(fix),
      code: code.trim() ? code : undefined,
      date,
      trackId: emptyToUndefined(trackId),
      topicId: trackId ? emptyToUndefined(topicId) : undefined,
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
    <Panel
      open
      title={mistake ? 'Erro no diário' : 'Registrar erro'}
      onClose={onClose}
      primary={{ label: mistake ? 'Salvar' : 'Registrar', form: formId, disabled: saving }}
      footerStart={
        onDelete && (
          <button type="button" className="btn btn-danger" onClick={onDelete}>
            Excluir
          </button>
        )
      }
    >
      <form id={formId} className="form-columns" onSubmit={submit} noValidate>
        <div className="form-grid">
          <p className="form-section">O que aconteceu</p>
          <TextField
            label="O erro"
            autoFocus={!mistake}
            value={title}
            onChange={setTitle}
            error={errors.title}
            placeholder="Ex.: char + char deu um número"
            maxLength={200}
            autoComplete="off"
          />
          <TextAreaField
            label="Causa"
            value={cause}
            onChange={setCause}
            maxLength={2000}
            hint="Por que aconteceu. É isso que fixa."
          />
          <TextAreaField label="Como corrigir" value={fix} onChange={setFix} maxLength={2000} />
          <TextField label="Data" type="date" value={date} onChange={setDate} error={errors.date} />
        </div>
        <div className="form-grid">
          <p className="form-section">Onde</p>
          <div className="form-row">
            <SelectField
              label="Trilha"
              value={trackId}
              onChange={(value) => {
                setTrackId(value);
                setTopicId('');
              }}
              options={trackOptions.ids}
              labels={trackOptions.labels}
            />
            <SelectField
              label="Tópico"
              value={topicId}
              onChange={setTopicId}
              options={topicOptions.ids}
              labels={topicOptions.labels}
              disabled={!trackId}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor={`${formId}-code`}>
              Código (opcional)
            </label>
            <textarea
              id={`${formId}-code`}
              className="input code-input"
              rows={9}
              value={code}
              maxLength={5000}
              spellCheck={false}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Panel>
  );
}
