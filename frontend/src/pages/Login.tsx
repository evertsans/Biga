import { useState } from 'react';
import { authApi, setToken } from '../lib/api';
import type { User } from '../types';

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = mode === 'login'
        ? await authApi.login(email, password)
        : await authApi.register({ email, password, name, company: company || undefined });
      setToken(result.accessToken);
      onLogin(result.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login card">
      <h1>BigaSup</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>Chamados e campanhas educacionais.</p>
      <div className="tabs">
        <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Entrar</button>
        <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Cadastrar</button>
      </div>
      <form onSubmit={submit}>
        {mode === 'register' && (
          <>
            <label>Nome</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required />
            <label>Empresa</label>
            <input value={company} onChange={(e) => setCompany(e.target.value)} />
          </>
        )}
        <label>E-mail</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label>Senha</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        {error && <div className="notice error">{error}</div>}
        <button className="btn" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
    </div>
  );
}
