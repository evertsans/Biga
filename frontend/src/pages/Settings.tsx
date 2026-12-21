import { useEffect, useState } from 'react';
import { devicesApi } from '../lib/api';
import { enableFcm, enableWebPush } from '../lib/notifications';

export default function Settings() {
  const [devices, setDevices] = useState<any>({ fcm: [], webPush: [] });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    devicesApi.list().then(setDevices).catch((e) => setError(e.message));
  }, []);

  async function activate(kind: 'web' | 'fcm') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const message = kind === 'web' ? await enableWebPush() : await enableFcm();
      setNotice(message);
      setDevices(await devicesApi.list());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2>Notificações deste dispositivo</h2>
      <p style={{ color: '#64748b' }}>
        Ative para receber avisos de novos chamados e links das campanhas educacionais.
      </p>
      <button className="btn" disabled={busy} onClick={() => activate('web')}>Ativar Web Push (PWA)</button>{' '}
      <button className="btn secondary" disabled={busy} onClick={() => activate('fcm')}>Ativar FCM</button>
      {error && <div className="notice error">{error}</div>}
      {notice && <div className="notice success">{notice}</div>}

      <h3>Dispositivos registrados</h3>
      <p>FCM: {devices.fcm.length} · Web Push: {devices.webPush.length}</p>
      {devices.fcm.map((d: any) => (
        <div className="stat" key={d.id}><span>FCM · {d.platform || 'web'}</span><small>{new Date(d.createdAt).toLocaleDateString('pt-BR')}</small></div>
      ))}
      {devices.webPush.map((d: any) => (
        <div className="stat" key={d.id}><span>Web Push · {d.endpoint.slice(0, 48)}…</span><small>{new Date(d.createdAt).toLocaleDateString('pt-BR')}</small></div>
      ))}
    </div>
  );
}
