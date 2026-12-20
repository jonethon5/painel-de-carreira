import { Bell, BellOff, CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useData } from '../../app/contexts';
import { REMINDER_LABELS } from '../../domain/ics';
import { IcsDialog } from './IcsDialog';
import { useEnableNotifications } from './useEnableNotifications';

/** Ajustes de alertas: avisos do navegador e exportação para o calendário. */
export function AlertsCard() {
  const { settings } = useData();
  const notifications = useEnableNotifications();
  const [exporting, setExporting] = useState(false);

  const on = settings.notifications === true && notifications.support === 'granted';
  const reminders = settings.icsReminders.length
    ? settings.icsReminders.map((m) => REMINDER_LABELS[m] ?? `${m} min antes`).join(', ')
    : 'nenhum';

  return (
    <section className="settings-card">
      <h2>
        <Bell size={16} aria-hidden />
        Alertas e calendário
      </h2>
      <p className="muted">
        Os avisos do navegador chegam enquanto o Painel estiver aberto, mesmo em outra aba. Com o
        app fechado, quem avisa é o seu calendário: exporte os prazos em .ics e importe no Google
        Agenda ou no calendário do celular. Avisos com o app fechado, sem o .ics, precisam de um
        servidor e ficam para uma fase futura.
      </p>
      <p className="backup-status">Lembretes: {reminders}.</p>
      <div className="settings-actions">
        {on ? (
          <button type="button" className="btn" onClick={() => void notifications.turnOff()}>
            <BellOff size={14} aria-hidden />
            Desligar avisos
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={notifications.support === 'unsupported' || notifications.support === 'denied'}
            onClick={() => void notifications.turnOn()}
          >
            <Bell size={14} aria-hidden />
            Ligar avisos do navegador
          </button>
        )}
        <button type="button" className="btn" onClick={() => setExporting(true)}>
          <CalendarPlus size={14} aria-hidden />
          Exportar para o calendário (.ics)
        </button>
      </div>
      {notifications.support === 'denied' && (
        <p className="notice notice-warning">
          O navegador está bloqueando os avisos deste site. Para ligar, clique no cadeado ao lado do
          endereço e permita as notificações.
        </p>
      )}
      {notifications.support === 'unsupported' && (
        <p className="notice notice-warning">
          Este navegador não mostra avisos. No iPhone, eles só funcionam com o app instalado na tela
          de início. Use o .ics.
        </p>
      )}
      <IcsDialog open={exporting} onClose={() => setExporting(false)} />
    </section>
  );
}
