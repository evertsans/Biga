import { useCallback, useEffect, useState } from 'react';
import { ticketsApi } from '../lib/api';
import type { Ticket, User } from '../types';

const STATUS = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export default function Tickets({ user }: { user: User }) {
  const [items, setItems] = useState<Ticket[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [form, setForm] = useState({ title: '', description: '', priority: 'MEDIUM', category: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const staff = user.role !== 'CUSTOMER';

  const load = useCallback(async () => {
    const data = await ticketsApi.list();
    setItems(data.items);
    setTotal(data.total);
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);

  async function open(id: string) {
    try {
      setSelected(await ticketsApi.get(id));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      const ticket = await ticketsApi.create({
        title: form.title,
        description: form.description,
        priority: form.priority,
        category: form.category || undefined,
      });
      setForm({ title: '', description: '', priority: 'MEDIUM', category: '' });
      setNotice(`Chamado ${ticket.code} aberto. Notificações enviadas.`);
      await load();
      await open(ticket.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function changeStatus(status: string) {
    if (!selected) return;
    try {
      setSelected(await ticketsApi.update(selected.id, { status }));
      await load();
      setNotice('Status atualizado e dono do chamado notificado.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !message.trim()) return;
    try {
      await ticketsApi.message(selected.id, message);
      setMessage('');
      await open(selected.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="grid">
      <div>
        <div className="card">
          <h2>Abrir chamado</h2>
          <form onSubmit={create}>
            <label>Título</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="Ex.: Sistema não acessa after sales" />
            <label>Categoria</label>
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Opcional" />
            <label>Prioridade</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {PRIORITY.map((p) => <option key={p}>{p}</option>)}
            </select>
            <label>Descrição</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required placeholder="Descreva o problema…" />
            <button className="btn">Abrir chamado</button>
          </form>
          {error && <div className="notice error">{error}</div>}
          {notice && <div className="notice success">{notice}</div>}
        </div>

        <div className="card">
          <h2>Chamados ({total})</h2>
          {items.length === 0 ? <p className="empty">Nenhum chamado ainda.</p> : (
            <ul className="list">
              {items.map((ticket) => (
                <li key={ticket.id} className={selected?.id === ticket.id ? 'selected' : ''} onClick={() => open(ticket.id)}>
                  <div><span className="badge">{ticket.code}</span> <span className="title">{ticket.title}</span></div>
                  <div className="meta">
                    <span className={`badge ${ticket.status}`}>{ticket.status}</span>{' '}
                    <span className={`badge ${ticket.priority}`}>{ticket.priority}</span>{' '}
                    {staff && ticket.owner?.name} · {new Date(ticket.createdAt).toLocaleString('pt-BR')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card">
        {!selected ? (
          <p className="empty">Selecione um chamado para ver os detalhes.</p>
        ) : (
          <>
            <h2><span className="badge">{selected.code}</span> {selected.title}</h2>
            <p style={{ whiteSpace: 'pre-wrap' }}>{selected.description}</p>
            <div className="meta" style={{ color: '#64748b', fontSize: 13 }}>
              Aberto por {selected.owner?.name} · {new Date(selected.createdAt).toLocaleString('pt-BR')}
            </div>
            {staff && (
              <>
                <h3>Atendimento</h3>
                <label>Status</label>
                <select value={selected.status} onChange={(e) => changeStatus(e.target.value)}>
                  {STATUS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </>
            )}
            <h3>Conversa</h3>
            {(selected.messages || []).length === 0 && <p className="empty">Sem mensagens.</p>}
            {selected.messages?.map((msg) => (
              <div className="msg" key={msg.id}>
                <div className="who">{msg.author.name} · {new Date(msg.createdAt).toLocaleString('pt-BR')}</div>
                <p>{msg.body}</p>
              </div>
            ))}
            <form onSubmit={sendMessage}>
              <label>Nova mensagem</label>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} required />
              <button className="btn small">Enviar mensagem</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
