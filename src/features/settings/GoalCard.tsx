import { Target } from 'lucide-react';
import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';

const PRESETS = [3, 5, 10, 15, 20];
const MIN = 1;
const MAX = 100;

/** Meta diária de candidaturas, usada no Início e na aba Candidaturas. */
export function GoalCard() {
  const { store, settings } = useData();
  const toast = useToast();
  const [draft, setDraft] = useState(String(settings.dailyGoal));
  const [synced, setSynced] = useState(settings.dailyGoal);
  // Se a meta mudar por fora (restaurar backup), o campo acompanha.
  if (synced !== settings.dailyGoal) {
    setSynced(settings.dailyGoal);
    setDraft(String(settings.dailyGoal));
  }

  const value = Number(draft);
  const valid = /^\d+$/.test(draft.trim()) && value >= MIN && value <= MAX;

  const save = async (next: number) => {
    setDraft(String(next));
    if (next === settings.dailyGoal) return;
    await store.settings.update({ dailyGoal: next });
    toast(`Meta: ${next} ${next === 1 ? 'candidatura' : 'candidaturas'} por dia`);
  };

  const commit = () => {
    if (valid) void save(value);
    else setDraft(String(settings.dailyGoal));
  };

  return (
    <section className="settings-card">
      <h2>
        <Target size={16} aria-hidden />
        Meta diária
      </h2>
      <p className="muted">
        Quantas candidaturas você quer enviar por dia. No Início, a meta do período é essa
        quantidade vezes os dias escolhidos (7 dias com meta {settings.dailyGoal} ={' '}
        {settings.dailyGoal * 7}). Também aparece na barra de Candidaturas.
      </p>
      <div className="goal-row">
        <label className="goal-field">
          <span className="sr-only">Candidaturas por dia</span>
          <input
            className="input"
            inputMode="numeric"
            value={draft}
            maxLength={3}
            aria-invalid={!valid || undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          <span className="muted">por dia</span>
        </label>
        <div className="goal-presets" role="group" aria-label="Metas comuns">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="btn btn-sm"
              aria-pressed={settings.dailyGoal === preset}
              onClick={() => void save(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
      {!valid && <p className="field-error">Use um número inteiro de 1 a 100.</p>}
    </section>
  );
}
