import { useEffect, useState } from 'react';
import { useApp } from '../state';
import { connectWithToken, DEFAULT_DATA_REPO, testGitHub } from '../storage';
import { decryptConn, fetchAccessFile, type AccessFile } from '../access';
import { Busy } from '../components/ui';

// a jelszókezelők ne töltsék ki a token-mezőket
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
          {busy ? 'Ellenőrzés…' : 'Belépés tokennel'}
        </button>
      </div>
    </form>
  );
}

function PasswordForm({ file }: { file: AccessFile }) {
  const { setConn } = useApp();
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const c = await decryptConn(file, pw);
      try {
        await testGitHub(c);
      } catch (err) {
        const m = (err as Error).message;
        throw new Error(/token/i.test(m) ? 'A jelszó jó, de a tárolt hozzáférés lejárt. A tulajdonosnak meg kell újítania a Beállításokban.' : m);
      }
      setConn(c);
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" style={{ gap: 12 }} onSubmit={login}>
      <input type="text" name="username" value="portfolio" autoComplete="username" readOnly hidden />
      <label className="field">
        Jelszó
        <input type="password" name="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      </label>
      {msg && <div className="bad">{msg}</div>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !pw}>
          {busy ? 'Belépés…' : 'Belépés'}
        </button>
      </div>
    </form>
  );
}

export default function Login() {
  const [file, setFile] = useState<AccessFile | null | undefined>(undefined);
  useEffect(() => {
    fetchAccessFile().then(setFile).catch(() => setFile(null));
  }, []);

  return (
    <div className="login">
      <div className="card stack">
        <div className="row">
          <img src="./icon.svg" alt="" width={36} height={36} />
          <h1>Portfólió</h1>
        </div>
        {file === undefined && <Busy text="Betöltés…" />}
        {file && <PasswordForm file={file} />}
        {file === null && (
          <>
            <p className="muted" style={{ margin: 0 }}>Első belépés: illeszd be a GitHub tokenedet. Utána a Beállításokban jelszót adhatsz meg, és onnantól elég a jelszó.</p>
            <GitHubForm />
          </>
        )}
        {file && (
          <details>
            <summary className="small muted">Belépés GitHub tokennel</summary>
            <div style={{ marginTop: 12 }}><GitHubForm /></div>
          </details>
        )}
        <div className="small muted">A belépés ezen az eszközön megmarad. Kilépni a Beállításokban tudsz.</div>
      </div>
    </div>
  );
}
