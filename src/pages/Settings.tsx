import { useEffect, useRef, useState } from 'react';
import { fetchAccessFile, MIN_PASSWORD, removeAccessFile, saveAccessFile } from '../access';
import { useApp } from '../state';
import type { Account, Asset, PortfolioData, Platform } from '../types';
import { EditableTable } from '../components/EditableTable';
import { GitHubForm } from './Login';
import { fmtHUF, todayISO, uid } from '../format';

function PasswordSetup() {
  const { conn, toast } = useApp();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    fetchAccessFile().then((f) => setEnabled(!!f));
  }, []);
  if (conn?.kind !== 'github') return null;

  const save = async () => {
    if (pw !== pw2) return toast('A két jelszó nem egyezik.', 'err');
    setBusy(true);
    try {
      await saveAccessFile(conn, pw);
      setPw('');
      setPw2('');
      setEnabled(true);
      toast('Jelszavas belépés beállítva. Pár perc múlva minden eszközön működik.');
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };
  const off = async () => {
    if (!window.confirm('Kikapcsolod a jelszavas belépést? Utána csak tokennel lehet belépni.')) return;
    try {
      await removeAccessFile(conn);
      setEnabled(false);
      toast('Jelszavas belépés kikapcsolva');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <div className="card">
      <div className="card-head">
        <h2>Jelszavas belépés</h2>
        {enabled != null && <span className={`badge ${enabled ? '' : 'warn'}`}>{enabled ? 'bekapcsolva' : 'nincs beállítva'}</span>}
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>
        A jelenlegi hozzáférést (tokent) ezzel a jelszóval titkosítva elmentem. Utána bárki, bármilyen eszközön, csak a jelszóval be tud lépni –
        pl. a családod vészhelyzetben. A titkosított adat nyilvános helyen van, ezért <b>erős jelszót</b> válassz: legalább {MIN_PASSWORD} karakter,
        legjobb egy 3–4 szavas mondat (pl. „kék-bicikli-hajdú-esernyő”). Ha a token lejár, újíts meg és állítsd be itt újra a jelszót.
      </p>
      <div className="grid g2" style={{ maxWidth: 560 }}>
        <label className="field">
          Új jelszó
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <label className="field">
          Jelszó még egyszer
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </label>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="primary" onClick={save} disabled={busy || pw.length < MIN_PASSWORD || !pw2}>
          {busy ? 'Mentés…' : enabled ? 'Jelszó cseréje' : 'Jelszó beállítása'}
        </button>
        {pw && pw.length < MIN_PASSWORD && <span className="small muted">még {MIN_PASSWORD - pw.length} karakter</span>}
        {enabled && <button className="ghost danger" onClick={off}>Kikapcsolás</button>}
      </div>
    </div>
  );
}

export default function Settings() {
  const { data, store, conn, setConn, update, toast } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);

  const exportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `portfolio-mentes-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as PortfolioData;
      if (parsed.version !== 1 || !Array.isArray(parsed.transactions)) throw new Error('Ez nem portfólió-mentés');
      if (!window.confirm('A mentés FELÜLÍRJA a jelenlegi adatokat. Folytatod?')) return;
      await update(() => parsed);
      toast('Mentés visszatöltve');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title"><h1>Beállítások</h1></div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Tárhely és belépés</h2></div>
        <p>Jelenleg: <b>{store?.label ?? 'nincs kapcsolat'}</b></p>
        <div className="row">
          {import.meta.env.DEV && conn?.kind !== 'local' && <button onClick={() => setConn({ kind: 'local' })}>Helyi mappa használata</button>}
          {conn?.kind === 'github' && (
            <button className="danger" onClick={() => window.confirm('Kilépsz ezen az eszközön? (A token törlődik a böngészőből.)') && setConn(null)}>
              Kilépés ezen az eszközön
            </button>
          )}
        </div>
        {conn?.kind !== 'github' && (
          <details style={{ marginTop: 14 }}>
            <summary>Kapcsolódás GitHub adat-repóhoz</summary>
            <div style={{ marginTop: 12, maxWidth: 460 }}><GitHubForm /></div>
          </details>
        )}
      </div>

      {conn?.kind === 'github' && <PasswordSetup />}

      <div className="card">
        <div className="card-head"><h2>Biztonsági mentés</h2></div>
        <p className="muted small">Letöltheted az összes adatot egy JSON fájlba, és vissza is töltheted.</p>
        <div className="row">
          <button onClick={exportJson} disabled={!data}>⭳ Mentés letöltése</button>
          <button onClick={() => fileRef.current?.click()} disabled={!store}>⭱ Mentés visszatöltése</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
        </div>
      </div>

      {data && (
        <>
          <div className="card">
            <div className="card-head">
              <h2>Platformok</h2>
              <span className="muted small">A befizetett összeg alapján számolom a hozamot.</span>
            </div>
            <EditableTable<Platform>
              rows={data.platforms}
              rowKey={(r) => r.id}
              addLabel="Platform"
              makeNew={() => ({ id: uid(), name: '', investedHUF: 0 })}
              onChange={(r) => update((d) => ({ ...d, platforms: r }))}
              cols={[
                { key: 'name', label: 'Név', type: 'text' },
                { key: 'investedHUF', label: 'Befizetett összeg (Ft)', type: 'number', render: (r) => fmtHUF(r.investedHUF ?? 0) },
                { key: 'note', label: 'Megjegyzés', type: 'text' },
              ]}
            />
          </div>

          <div className="card">
            <div className="card-head"><h2>Számlák</h2></div>
            <EditableTable<Account>
              rows={data.accounts}
              rowKey={(r) => r.id}
              addLabel="Számla"
              makeNew={() => ({ id: uid(), platformId: data.platforms[0]?.id ?? '', name: '' })}
              onChange={(r) => update((d) => ({ ...d, accounts: r }))}
              cols={[
                { key: 'name', label: 'Név', type: 'text' },
                { key: 'platformId', label: 'Platform', type: 'select', options: data.platforms.map((p) => [p.id, p.name]) },
                { key: 'tbszYear', label: 'TBSZ gyűjtőév', type: 'number', placeholder: 'ha TBSZ', render: (r) => r.tbszYear ?? '–' },
              ]}
            />
          </div>

          <div className="card">
            <div className="card-head">
              <h2>Eszközök (tickerek)</h2>
              <span className="muted small">
                Yahoo-szimbólum: a finance.yahoo.com-on keresd meg (pl. Xetra: SXR8.DE, London: VHYD.L, kripto: ETH-USD).
              </span>
            </div>
            <EditableTable<Asset>
              rows={data.assets}
              rowKey={(r) => r.id}
              addLabel="Eszköz"
              makeNew={() => ({ id: '', name: '', class: 'stock', currency: 'USD', yahoo: '' })}
              onChange={(r) => update((d) => ({ ...d, assets: r.map((a) => ({ ...a, id: a.id.trim().toUpperCase() || uid() })) }))}
              cols={[
                { key: 'id', label: 'Rövid név', type: 'text', render: (r) => <b>{r.id}</b> },
                { key: 'name', label: 'Megnevezés', type: 'text' },
                { key: 'class', label: 'Típus', type: 'select', options: [['etf', 'ETF'], ['stock', 'Részvény'], ['crypto', 'Kripto']] },
                { key: 'currency', label: 'Deviza', type: 'select', options: [['USD', 'USD'], ['EUR', 'EUR'], ['HUF', 'HUF']] },
                { key: 'yahoo', label: 'Yahoo-szimbólum', type: 'text' },
                { key: 'manualPrice', label: 'Kézi ár', type: 'number', placeholder: 'ha nincs Yahoo' },
              ]}
            />
            <div className="small muted" style={{ marginTop: 8 }}>Új eszköz felvétele után nyomd meg az „Árfolyamok frissítése” gombot.</div>
          </div>
        </>
      )}
    </div>
  );
}
