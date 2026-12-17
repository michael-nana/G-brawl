import './login.css';
import { FormEvent, useState } from 'react';
import { apiBase, request } from '../../api';
export function LoginPage({
  onLogin,
  notify,
}: {
  onLogin: (s: any, api: string) => void;
  notify: (m: string, b?: boolean) => void;
}) {
  const [api] = useState(apiBase());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    localStorage.setItem('gbrawl.backoffice.api', api.trim().replace(/\/+$/u, ''));
    try {
      const result = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: data.get('email'), password: data.get('password') }),
      });
      if (result.user.role !== 'ADMIN') throw new Error('Ce compte n’a pas le rôle ADMIN.');
      onLogin(result, api);
    } catch (err) {
      setError((err as Error).message);
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-wrap">
      <div className="login-hero" aria-hidden="true">
        <div className="speech">Mot de passe, chef ?</div>
        <img src="/assets/login.webp" alt="" />
      </div>
      <section className="login-card">
        <div className="brand-row">
          <span className="brand">G-BRAWL</span>
          <span className="brand-badge">QG</span>
        </div>
        <div className="eyebrow">Espace d’administration</div>
        <h1>Content de te revoir.</h1>
        <p className="muted">Connecte-toi avec un compte administrateur pour gérer le jeu.</p>
        {error && <div className="error">{error}</div>}
        <form onSubmit={submit}>

          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <button className="btn full" disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

      </section>
    </div>
  );
}
