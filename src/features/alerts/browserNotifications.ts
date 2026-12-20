/** Estado da permissão de avisos neste navegador. */
export type NotificationSupport = 'unsupported' | 'default' | 'granted' | 'denied';

export function notificationSupport(): NotificationSupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** Pede a permissão. Só chame depois de um clique do usuário. */
export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (notificationSupport() === 'unsupported') return 'unsupported';
  return Notification.requestPermission();
}

/**
 * Mostra um aviso. Pelo service worker quando houver (no Android é o único jeito
 * que funciona); senão, direto pela página.
 */
export async function showNotification(title: string, options: NotificationOptions) {
  if (notificationSupport() !== 'granted') return;
  const icon = '/pwa-192.png';
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, { icon, ...options });
      return;
    }
  } catch {
    // Sem service worker: cai para o aviso da página.
  }
  new Notification(title, { icon, ...options });
}
