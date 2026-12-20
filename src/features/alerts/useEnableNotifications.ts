import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import {
  notificationSupport,
  requestNotificationPermission,
  showNotification,
  type NotificationSupport,
} from './browserNotifications';

/** Liga e desliga os avisos do navegador. A permissão só é pedida no clique. */
export function useEnableNotifications() {
  const { store } = useData();
  const toast = useToast();
  const [support, setSupport] = useState<NotificationSupport>(notificationSupport);

  const turnOn = async () => {
    const result = await requestNotificationPermission();
    setSupport(result);
    if (result !== 'granted') {
      toast(
        result === 'denied'
          ? 'O navegador bloqueou os avisos. Libere nas configurações do site.'
          : 'Avisos não ativados',
      );
      return false;
    }
    await store.settings.update({ notifications: true });
    await showNotification('Avisos ligados', {
      body: 'Você vai ser avisado dos prazos enquanto o Painel estiver aberto.',
      tag: 'painel-teste',
    });
    toast('Avisos ligados');
    return true;
  };

  const turnOff = async () => {
    await store.settings.update({ notifications: false });
    toast('Avisos desligados');
  };

  return { support, turnOn, turnOff };
}
