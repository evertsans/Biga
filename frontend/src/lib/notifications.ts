import { devicesApi, publicConfig } from './api';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

/** Habilita Web Push (PWA) e registra a subscription no backend. */
export async function enableWebPush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Este navegador não suporta Web Push');
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Permissão de notificação negada');

  const config = await publicConfig();
  if (!config.vapidPublicKey) throw new Error('VAPID não configurado no servidor');

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey) as BufferSource,
  });

  await devicesApi.webPush(subscription);
  return 'Web Push ativado neste dispositivo.';
}

/** Registra o token FCM Web (Firebase) no backend, se as credenciais existirem. */
export async function enableFcm(): Promise<string> {
  const config = await publicConfig();
  const firebaseConfig = config.firebase;
  if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId) {
    throw new Error('Firebase não configurado no servidor');
  }

  const { initializeApp, getApps } = await import('firebase/app');
  const { getMessaging, getToken, onMessage } = await import('firebase/messaging');
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig as any);
  const messaging = getMessaging(app);

  const token = await getToken(messaging);
  if (!token) throw new Error('Não foi possível obter o token FCM');

  await devicesApi.fcm(token, 'web');

  onMessage(messaging, (payload) => {
    new Notification(payload.notification?.title || 'BigaSup', {
      body: payload.notification?.body || '',
    });
  });

  return 'FCM ativado neste dispositivo.';
}
