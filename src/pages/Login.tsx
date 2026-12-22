import { useState } from 'react';
import { useApp } from '../state';
import { testGitHub } from '../storage';

export function GitHubForm({ onDone }: { onDone?: () => void }) {
  const { setConn } = useApp();
  const [repo, setRepo] = useState('');
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setBusy(true);
    setMsg(null);
    const c = { kind: 'github' as const, repo: repo.trim().replace(/^https:\/\/github.com\//, '').replace(/\/$/, ''), token: token.trim() };
    try {
      const text = await testGitHub(c);
      setMsg({ ok: true, text });
      setConn(c);
      onDone?.();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <label className="field">
        Adat-repó (felhasználó/repó)
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="pl. felhasznalonev/portfolio-data" autoComplete="username" />
      </label>
      <label className="field">
        GitHub token
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoComplete="current-password" />
      </label>
      {msg && <div className={msg.ok ? 'good' : 'bad'}>{msg.text}</div>}
      <div className="row">
        <button className="primary" onClick={connect} disabled={busy || !repo || !token}>
          {busy ? 'Ellenőrzés…' : 'Belépés'}
        </button>
      </div>
      <div className="small muted">A token csak ezen az eszközön, a böngészőben tárolódik. Kilépni a Beállításokban tudsz.</div>
    </div>
  );
}

export default function Login() {
  return (
    <div className="login">
      <div className="card stack">
        <div className="row">
          <img src="./icon.svg" alt="" width={36} height={36} />
          <h1>Portfólió</h1>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Az adataid egy privát GitHub repóban vannak. Belépéshez add meg a repó nevét és a hozzá tartozó tokent.
        </p>
        <GitHubForm />
      </div>
    </div>
  );
}
