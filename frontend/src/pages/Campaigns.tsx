import { useCallback, useEffect, useState } from 'react';
import { campaignsApi } from '../lib/api';
import type { Campaign, User } from '../types';

const EMPTY = {
  name: '', subject: '', bodyHtml: '', linkUrl: 'https://', channel: 'BOTH',
};

export default function Campaigns({ user }: { user: User }) {
  const [items, setItems] = useState<Campaign[]>([]);
  const [selected, setSelected] = useState<Campaign | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const staff = user.role !== 'CUSTOMER';

  const load = useCallback(async () => {
    setItems(await campaignsApi.list());
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);

  async function open(id: string) {
    try {
      setSelected(await campaignsApi.get(id));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const campaign = await campaignsApi.create(form);
      setForm({ ...EMPTY });
      await load();
      await open(campaign.id);
      setNotice('Campanha criada. Envie quando estiver pronta.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function send() {
    if (!selected) return;
    setError('');
    try {
      const result = await campaignsApi.send(selected.id);
      await load();
      await open(selected.id);
      setNotice(`${result.queued} notificações enfileiradas.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="grid">
      <div>
        {staff && (
          <div className="card">
            <h2>Nova campanha educacional</h2>
            <form onSubmit={create}>
              <label>Nome interno</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Ex.: Boas práticas de backup" />
              <label>Assunto do e-mail</label>
              <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
              <label>Conteúdo (HTML)</label>
              <textarea value={form.bodyHtml} onChange={(e) => setForm({ ...form, bodyHtml: e.target.value })} required placeholder="<p>Veja como proteger seus dados…</p>" />
              <label>Link útil</label>
              <input value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} required />
              <label>Canal</label>
              <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                <option value="BOTH">E-mail + Push</option>
                <option value="EMAIL">Somente e-mail</option>
                <option value="PUSH">Somente push</option>
              </select>
              <button className="btn">Criar campanha</button>
            </form>
          </div>
        )}
        {error && <div className="notice error">{error}</div>}
        {notice && <div className="notice success">{notice}</div>}
        <div className="card">
          <h2>Campanhas</h2>
          {items.length === 0 ? <p className="empty">Nenhuma campanha criada.</p> : (
            <ul className="list">
              {items.map((campaign) => (
                <li key={campaign.id} className={selected?.id === campaign.id ? 'selected' : ''} onClick={() => open(campaign.id)}>
                  <div><span className="title">{campaign.name}</span></div>
                  <div className="meta">
                    <span className={`badge ${campaign.status}`}>{campaign.status}</span>{' '}
                    <span className="badge">{campaign.channel}</span> · {campaign._count?.recipients ?? 0} destinatários
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card">
        {!selected ? <p className="empty">Selecione uma campanha para ver os detalhes.</p> : (
          <>
            <h2>{selected.name}</h2>
            <p><strong>Assunto:</strong> {selected.subject}</p>
            <p><strong>Link:</strong> <a href={selected.linkUrl} target="_blank" rel="noreferrer">{selected.linkUrl}</a></p>
            <p><span className={`badge ${selected.status}`}>{selected.status}</span></p>
            {staff && selected.status === 'DRAFT' && (
              <button className="btn" onClick={send}>Enviar para todos os clientes</button>
            )}
            <h3>Destinatários</h3>
            {selected.recipients?.length === 0 && <p className="empty">Sem destinatários.</p>}
            {selected.recipients?.map((r) => (
              <div className="stat" key={r.id}>
                <span>{r.user.name} <small style={{ color: '#64748b' }}>({r.user.email})</small></span>
                <span className={`badge ${r.status}`}>{r.status}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
