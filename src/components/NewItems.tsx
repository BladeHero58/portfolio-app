import { useState } from 'react';
import { useApp } from '../state';
import type { Account, Asset, AssetClass, Ccy } from '../types';
import { Modal } from './ui';
import { uid } from '../format';

const NEW = '__new__';

/** Javasolt Yahoo-szimbólum a ticker, típus és deviza alapján */
function suggestYahoo(ticker: string, cls: AssetClass, ccy: Ccy) {
  const t = ticker.trim().toUpperCase();
  if (!t) return '';
  if (cls === 'crypto') return `${t}-USD`;
  if (cls === 'etf' && ccy === 'EUR') return `${t}.DE`;
  if (ccy === 'HUF') return `${t}.BD`;
  return t;
}

export function NewAssetModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { data, update, refreshPrices } = useApp();
  const [a, setA] = useState<Asset>({ id: '', name: '', class: 'stock', currency: 'USD', yahoo: '' });
  const [yahooTouched, setYahooTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const yahoo = yahooTouched ? a.yahoo ?? '' : suggestYahoo(a.id, a.class, a.currency);
  const set = (p: Partial<Asset>) => setA({ ...a, ...p });

  const save = async () => {
    const id = a.id.trim().toUpperCase();
    if (!id) return setErr('Add meg a rövid nevet (tickert).');
    if (data?.assets.some((x) => x.id === id)) return setErr(`Már van ${id} nevű eszköz – válaszd ki a listából.`);
    const asset: Asset = {
      id,
      name: a.name.trim() || id,
      class: a.class,
      currency: a.currency,
      ...(yahoo.trim() ? { yahoo: yahoo.trim() } : {}),
      ...(a.manualPrice != null ? { manualPrice: a.manualPrice } : {}),
    };
    await update((d) => ({ ...d, assets: [...d.assets, asset] }));
    onCreated(id);
    onClose();
    // az új eszköz árfolyamának lekérése a háttérben
    if (asset.yahoo) refreshPrices();
  };

  return (
    <Modal title="Új eszköz" onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="grid g2">
          <label className="field">
            Rövid név / ticker
            <input autoFocus value={a.id} onChange={(e) => set({ id: e.target.value.toUpperCase() })} placeholder="pl. MSFT, VUSA, BTC" />
          </label>
          <label className="field">
            Típus
            <select value={a.class} onChange={(e) => set({ class: e.target.value as AssetClass })}>
              <option value="stock">Részvény</option>
              <option value="etf">ETF</option>
              <option value="crypto">Kripto</option>
            </select>
          </label>
        </div>
        <label className="field">
          Megnevezés
          <input value={a.name} onChange={(e) => set({ name: e.target.value })} placeholder="pl. Microsoft Corporation" />
        </label>
        <div className="grid g2">
          <label className="field">
            Deviza (amiben veszed)
            <select value={a.currency} onChange={(e) => set({ currency: e.target.value as Ccy })}>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="HUF">HUF</option>
            </select>
          </label>
          <label className="field">
            Yahoo-szimbólum
            <input
              value={yahoo}
              onChange={(e) => {
                setYahooTouched(true);
                set({ yahoo: e.target.value });
              }}
              placeholder="pl. MSFT, VUSA.DE, BTC-USD"
            />
          </label>
        </div>
        <div className="small muted">
          A Yahoo-szimbólumot a <a href={`https://finance.yahoo.com/lookup?s=${encodeURIComponent(a.id)}`} target="_blank" rel="noreferrer">finance.yahoo.com</a>{' '}
          keresőjében ellenőrizheted. Tőzsde-végződések: Xetra <b>.DE</b>, Amszterdam <b>.AS</b>, London <b>.L</b>, Budapest <b>.BD</b>; amerikai részvénynél nincs
          végződés; kriptónál <b>-USD</b>. Ha nincs Yahoo-ár, hagyd üresen, és adj meg kézi árat.
        </div>
        {!yahoo.trim() && (
          <label className="field">
            Kézi ár ({a.currency})
            <input type="number" step="any" value={a.manualPrice ?? ''} onChange={(e) => set({ manualPrice: e.target.value === '' ? null : Number(e.target.value) })} />
          </label>
        )}
        <div className="small muted">Állampapírt az Állampapírok oldalon vehetsz fel.</div>
        {err && <div className="bad">{err}</div>}
      </div>
      <div className="row end">
        <button className="ghost" onClick={onClose}>Mégse</button>
        <button className="primary" onClick={save}>Létrehozás</button>
      </div>
    </Modal>
  );
}

export function NewAccountModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { data, update } = useApp();
  const [name, setName] = useState('');
  const [platformId, setPlatformId] = useState(data?.platforms[0]?.id ?? NEW);
  const [platformName, setPlatformName] = useState('');
  const [tbsz, setTbsz] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return setErr('Add meg a számla nevét.');
    if (platformId === NEW && !platformName.trim()) return setErr('Add meg az új platform nevét.');
    const pid = platformId === NEW ? uid() : platformId;
    const acc: Account = { id: uid(), platformId: pid, name: name.trim(), ...(tbsz ? { tbszYear: Number(tbsz) } : {}) };
    await update((d) => ({
      ...d,
      platforms: platformId === NEW ? [...d.platforms, { id: pid, name: platformName.trim(), investedHUF: 0 }] : d.platforms,
      accounts: [...d.accounts, acc],
    }));
    onCreated(acc.id);
    onClose();
  };

  return (
    <Modal title="Új számla" onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <label className="field">
          Platform (bróker / bank)
          <select value={platformId} onChange={(e) => setPlatformId(e.target.value)}>
            {data?.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value={NEW}>+ Új platform…</option>
          </select>
        </label>
        {platformId === NEW && (
          <label className="field">
            Új platform neve
            <input autoFocus value={platformName} onChange={(e) => setPlatformName(e.target.value)} placeholder="pl. Trading 212, Erste" />
          </label>
        )}
        <label className="field">
          Számla neve
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="pl. IBKR TBSZ 2027" />
        </label>
        <label className="field">
          TBSZ gyűjtőév (ha TBSZ)
          <input type="number" value={tbsz} onChange={(e) => setTbsz(e.target.value)} placeholder="pl. 2027" />
        </label>
        {err && <div className="bad">{err}</div>}
      </div>
      <div className="row end">
        <button className="ghost" onClick={onClose}>Mégse</button>
        <button className="primary" onClick={save}>Létrehozás</button>
      </div>
    </Modal>
  );
}

/** Választó „+ Új …” opcióval a lista végén */
export function SelectWithNew({ value, options, onChange, newLabel, onNew }: {
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
  newLabel: string;
  onNew: () => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => (e.target.value === NEW ? onNew() : onChange(e.target.value))}
    >
      {options.map(([k, l]) => (
        <option key={k} value={k}>{l}</option>
      ))}
      <option value={NEW}>{newLabel}</option>
    </select>
  );
}
