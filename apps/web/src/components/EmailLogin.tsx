import { useState } from 'react';
import { api, API_BASE } from '../api/client';
import type { User } from '../api/client';

export function EmailLogin({ onLoginSuccess }: { onLoginSuccess: (user: User) => void | Promise<void> }) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMessage('');
    try {
      const res = await api.auth(signup ? 'signup' : 'login', { email, password });
      await onLoginSuccess(res.user!);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong');
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="email-login">
      <a href={`${API_BASE}/auth/google`} className="btn-github-oauth">Continue with Google</a>
      <input type="email" required aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" required minLength={signup ? 8 : 1} aria-label="Password"
        placeholder={signup ? 'New password, 8+ characters' : 'Password'} value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn-primary" disabled={busy}>{signup ? 'Create account' : 'Sign in'}</button>
      {message && <p role="alert">{message}</p>}
      <button type="button" className="btn-ghost" onClick={() => { setSignup(!signup); setMessage(''); }}>
        {signup ? 'I already have an account' : 'Create an account'}
      </button>
    </form>
  );
}
