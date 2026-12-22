import { useState } from 'react';
import { useApp } from '../state';
import { connectWithToken, DEFAULT_DATA_REPO } from '../storage';

// a jelszókezelők ne töltsék ki ezeket a mezőket
const NO_AUTOFILL = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
} as const;

export function GitHubForm({ onDone }: { onDone?: () => void }) {
  const { setConn } = useApp();
  const [token, setToken] = useState('');
  const [repo, setRepo] = useState('');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const connect = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const c = await connectWithToken(token, repo || undefined);
      setConn(c);
      onDone?.();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={connect} autoComplete="off">
      <label className="field">
        GitHub token
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <input
            {...NO_AUTOFILL}
            name="portfolio-access-key"
            type={show ? 'text' : 'password'}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="github_pat_…"
            style={{ flex: 1 }}
            autoFocus
          />
          <button type="button" className="sm ghost" onClick={() => setShow(!show)}>{show ? 'Elrejt' : 'Mutat'}</button>
        </div>
      </label>
      <details>
        <summary className="small muted">Más adat-repó használata</summary>
        <label className="field" style={{ marginTop: 8 }}>
          Repó (felhasználó/repó) – alapból: &lt;felhasználóneved&gt;/{DEFAULT_DATA_REPO}
          <input {...NO_AUTOFILL} name="portfolio-repo" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder={`felhasznalonev/${DEFAULT_DATA_REPO}`} />
        </label>
      </details>
      {msg && <div className="bad">{msg}</div>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !token}>
          {busy ? 'Ellenőrzés…' : 'Belépés'}
        </button>
      </div>
      <div className="small muted">A token csak ezen az eszközön, a böngészőben tárolódik. Kilépni a Beállításokban tudsz.</div>
    </form>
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
        <p className="muted" style={{ margin: 0 }}>Belépéshez illeszd be a GitHub tokenedet.</p>
        <GitHubForm />
      </div>
    </div>
  );
}
