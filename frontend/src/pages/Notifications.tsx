import { useEffect, useState } from 'react';
import { notificationsApi } from '../lib/api';

export default function Notifications() {
  const [logs, setLogs] = useState<any[]>([]);
  const [stats, setStats] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([notificationsApi.list(), notificationsApi.stats()])
      .then(([list, summary]) => {
        setLogs(list);
        setStats(summary);
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <div className="card">
        <h2>Visão geral das entregas</h2>
        {stats.length === 0 ? <p className="empty">Ainda não há notificações registradas.</p> : (
          <div className="grid">
            {stats.map((s, i) => (
              <div className="stat" key={i}>
                <span><strong>{s.channel}</strong> · {s.status}</span>
                <span>{s.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card">
        <h2>Histórico</h2>
        {error && <div className="notice error">{error}</div>}
        {logs.length === 0 ? <p className="empty">Nenhuma notificação enviada.</p> : (
          <div>
            {logs.map((log) => (
              <div className="stat" key={log.id}>
                <span>
                  <span className={`badge ${log.status}`}>{log.status}</span>{' '}
                  <span className="badge">{log.channel}</span> · <strong>{log.title}</strong>
                  <br />
                  <small style={{ color: '#64748b' }}>
                    {log.user?.name || '—'} · {new Date(log.createdAt).toLocaleString('pt-BR')}
                    {log.error ? ` · ${log.error}` : ''}
                  </small>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
