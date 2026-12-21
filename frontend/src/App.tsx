import { useEffect, useState } from 'react';
import { authApi, getToken, setToken } from './lib/api';
import type { User } from './types';
import Login from './pages/Login';
import Tickets from './pages/Tickets';
import Campaigns from './pages/Campaigns';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';

type Tab = 'tickets' | 'campaigns' | 'notifications' | 'settings';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'tickets', label: 'Chamados', icon: '🎫' },
  { id: 'campaigns', label: 'Campanhas', icon: '📢' },
  { id: 'notifications', label: 'Notificações', icon: '🔔' },
  { id: 'settings', label: 'Dispositivos', icon: '📱' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('tickets');

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    authApi.me()
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="app"><p className="empty">Carregando…</p></div>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>BigaSup</h1>
          <div className="user">{user.name} · {user.role.toLowerCase()}</div>
        </div>
        <button onClick={() => { setToken(null); setUser(null); }}>Sair</button>
      </header>

      <nav className="nav">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </nav>

      {tab === 'tickets' && <Tickets user={user} />}
      {tab === 'campaigns' && <Campaigns user={user} />}
      {tab === 'notifications' && <Notifications />}
      {tab === 'settings' && <Settings />}
    </div>
  );
}
