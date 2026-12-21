import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { downloadFile } from '../../components/download';
import { Modal } from '../../components/Modal';
import { openDeadlines } from '../../domain/alerts';
import {
  buildIcs,
  exportableDeadlines,
  icsFileName,
  REMINDER_LABELS,
  REMINDER_OPTIONS,
} from '../../domain/ics';

interface IcsDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Exporta os prazos para um .ics, escolhendo os lembretes. */
export function IcsDialog({ open, onClose }: IcsDialogProps) {
  if (!open) return null;
  return <IcsDialogContent onClose={onClose} />;
}

function IcsDialogContent({ onClose }: { onClose: () => void }) {
  const { store, applications, tasks, disciplines, assessments, settings } = useData();
  const { now, today } = useToday();
  const toast = useToast();
  const [reminders, setReminders] = useState<number[]>(settings.icsReminders);
  const [saving, setSaving] = useState(false);

  const items = exportableDeadlines(
    openDeadlines(applications, tasks, { disciplines, assessments }, now),
    today,
  );
  const counts = {
    application: items.filter((i) => i.kind === 'application').length,
    phase: items.filter((i) => i.kind === 'phase').length,
    task: items.filter((i) => i.kind === 'task').length,
    assessment: items.filter((i) => i.kind === 'assessment').length,
  };

  const toggle = (minutes: number, on: boolean) =>
    setReminders((list) =>
      on ? [...list, minutes].sort((a, b) => a - b) : list.filter((m) => m !== minutes),
    );

  const exportFile = async () => {
    setSaving(true);
    try {
      await store.settings.update({ icsReminders: reminders });
      downloadFile(icsFileName(today), buildIcs(items, { reminders, now }), 'text/calendar');
      toast(`${items.length} ${items.length === 1 ? 'prazo exportado' : 'prazos exportados'}`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Exportar para o calendário"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || items.length === 0}
            onClick={() => void exportFile()}
          >
            <CalendarPlus size={14} aria-hidden />
            Baixar .ics
          </button>
        </>
      }
    >
      <p className="muted">
        {items.length === 0
          ? 'Nenhum prazo de hoje em diante para exportar.'
          : `Vão ${items.length === 1 ? 'o prazo' : `os ${items.length} prazos`} de hoje em diante: ${[
              counts.task && `${counts.task} de tarefas`,
              counts.application && `${counts.application} de vagas`,
              counts.phase && `${counts.phase} de processos seletivos`,
              counts.assessment && `${counts.assessment} da faculdade`,
            ]
              .filter(Boolean)
              .join(', ')}.`}
      </p>
      <fieldset className="ics-reminders">
        <legend>Lembretes</legend>
        {REMINDER_OPTIONS.map((minutes) => (
          <label key={minutes} className="check-line">
            <input
              type="checkbox"
              checked={reminders.includes(minutes)}
              onChange={(e) => toggle(minutes, e.target.checked)}
            />
            {REMINDER_LABELS[minutes]}
          </label>
        ))}
      </fieldset>
      <p className="ics-help">
        Abra o arquivo no celular ou importe no Google Agenda (Configurações › Importar). Os
        lembretes avisam mesmo com o app fechado. Prazo sem hora vira evento de dia inteiro, e os
        lembretes contam a partir das 9h. Alguns calendários, como o Google Agenda, podem usar as
        notificações padrão da agenda em vez dos lembretes do arquivo. Quando surgirem prazos novos,
        exporte de novo: cada prazo tem um identificador fixo, o que evita duplicar na maioria dos
        calendários.
      </p>
    </Modal>
  );
}
