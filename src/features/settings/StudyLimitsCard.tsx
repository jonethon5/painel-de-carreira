import { Gauge } from 'lucide-react';
import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { DEFAULT_STUDY_LIMITS, studyLimitsOf } from '../../domain/dailyReview';
import type { StudyLimits } from '../../domain/types';

const FIELDS: { key: keyof StudyLimits; label: string; hint: string; min: number }[] = [
  {
    key: 'newTermsPerDay',
    label: 'Termos novos por dia',
    hint: 'Pendentes liberados para a revisão, na ordem de cadastro (0 = só pelo botão).',
    min: 0,
  },
  {
    key: 'termReviewsPerDay',
    label: 'Revisões de termos por dia',
    hint: 'O que passar fica para o dia seguinte, os mais atrasados primeiro.',
    min: 1,
  },
  {
    key: 'topicReviewsPerDay',
    label: 'Revisões de tópicos por dia',
    hint: 'Vale também para os tópicos que já existem.',
    min: 1,
  },
];

const MAX = 200;

/** Limites diários do Aprendizado, para as revisões não acumularem. */
export function StudyLimitsCard() {
  const { store, settings } = useData();
  const toast = useToast();
  const limits = studyLimitsOf(settings);

  const save = async (key: keyof StudyLimits, value: number) => {
    if (limits[key] === value) return;
    await store.settings.update({ studyLimits: { ...limits, [key]: value } });
    toast('Limite salvo');
  };

  const isDefault = FIELDS.every(({ key }) => limits[key] === DEFAULT_STUDY_LIMITS[key]);

  return (
    <section className="settings-card">
      <h2>
        <Gauge size={16} aria-hidden />
        Limites do estudo
      </h2>
      <p className="muted">
        Para a revisão de hoje não acumular. Nenhum item some: o que passa do limite continua na
        fila e entra primeiro no dia seguinte.
      </p>
      <div className="limits-grid">
        {FIELDS.map((field) => (
          <LimitField
            key={field.key}
            label={field.label}
            hint={field.hint}
            min={field.min}
            value={limits[field.key]}
            onSave={(value) => void save(field.key, value)}
          />
        ))}
      </div>
      {!isDefault && (
        <button
          type="button"
          className="btn btn-ghost btn-start"
          onClick={() => {
            void store.settings.update({ studyLimits: { ...DEFAULT_STUDY_LIMITS } });
            toast('Limites de volta ao padrão');
          }}
        >
          Voltar ao padrão (5, 5 e 5)
        </button>
      )}
    </section>
  );
}

function LimitField({
  label,
  hint,
  min,
  value,
  onSave,
}: {
  label: string;
  hint: string;
  min: number;
  value: number;
  onSave: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [synced, setSynced] = useState(value);
  // Se o valor mudar por fora (restaurar backup), o campo acompanha.
  if (synced !== value) {
    setSynced(value);
    setDraft(String(value));
  }
  const number = Number(draft);
  const valid = /^\d+$/.test(draft.trim()) && number >= min && number <= MAX;

  return (
    <label className="field limit-field">
      <span className="field-label">{label}</span>
      <input
        className="input"
        inputMode="numeric"
        value={draft}
        maxLength={3}
        aria-invalid={!valid || undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => (valid ? onSave(number) : setDraft(String(value)))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span className="field-hint">
        {valid ? hint : `Use um número inteiro de ${min} a ${MAX}.`}
      </span>
    </label>
  );
}
