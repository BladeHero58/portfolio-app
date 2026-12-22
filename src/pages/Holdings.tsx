import { useState } from 'react';
import { useApp } from '../state';
import { CLASS_LABEL, CLASS_ORDER, toHUF, type Position } from '../calc';
import type { AssetClass, Ccy } from '../types';
import type { CashBalance } from '../types';
import { Modal, SERIES } from '../components/ui';
import { EditableTable } from '../components/EditableTable';
import { fmtCcy, fmtCompact, fmtHUF, fmtNum, fmtPct, fmtSigned, uid } from '../format';

function QtyModal({ pos, onClose }: { pos: Position; onClose: () => void }) {
  const { update } = useApp();
  const unknown = pos.txns.filter((t) => t.type === 'buy' && t.qty == null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const save = async () => {
    await update((d) => {
      d.transactions = d.transactions.map((t) => {
        const v = Number(String(vals[t.id] ?? '').replace(',', '.'));
        if (!unknown.some((u) => u.id === t.id) || !v || v <= 0) return t;
        return { ...t, qty: v, price: (t.amount ?? 0) / v, note: undefined };
      });
      return d;
    });
    onClose();
  };
  return (
    <Modal title={`${pos.assetId} – darabszám megadása`} onClose={onClose}>
      <p className="muted small">
        Az Excelben ennél a tételnél csak a befektetett összeg szerepelt. Add meg, hány darab van belőle (a {pos.platformName} felületén látod). Az átlagárat
        ebből számolom: befektetett összeg ÷ darab. Ha később pontosítanád, a Tranzakciók oldalon tételesen is felviheted.
      </p>
      {unknown.map((t) => (
        <label className="field" key={t.id} style={{ marginBottom: 10 }}>
          Befektetve: {fmtCcy(t.amount ?? 0, pos.currency)} – darabszám
          <input autoFocus inputMode="decimal" value={vals[t.id] ?? ''} onChange={(e) => setVals({ ...vals, [t.id]: e.target.value })} placeholder="pl. 8,5" />
        </label>
      ))}
      <div className="row end">
        <button className="ghost" onClick={onClose}>Mégse</button>
        <button className="primary" onClick={save}>Mentés</button>
      </div>
    </Modal>
  );
}

type Filter = AssetClass | 'all';

interface Row {
  key: string;
  cls: AssetClass;
  platformId: string;
  label: string;
  sub: string;
  account: string;
  currency: Ccy;
  value: number;
  valueHUF: number;
  /** befektetett összeg az eszköz devizájában és forintban */
  cost: number;
  costHUF: number;
  pos?: Position;
}

function PlatformRow({ name, investedHUF, costHUF, valueHUF }: { name: string; investedHUF: number | null; costHUF: number; valueHUF: number }) {
  const gain = investedHUF ? valueHUF - investedHUF : null;
  return (
    <tr className="group">
      <td colSpan={4}>
        {name}
        {investedHUF != null && investedHUF > 0 && (
          <span className="muted small" style={{ fontWeight: 400, marginLeft: 10 }}>
            befizetve: {fmtHUF(investedHUF)}
          </span>
        )}
      </td>
      <td className="num">{fmtCompact(costHUF)}</td>
      <td />
      <td className="num">{fmtCompact(valueHUF)}</td>
      <td className={`num ${gain == null ? '' : gain >= 0 ? 'good' : 'bad'}`} colSpan={2}>
        {gain != null && (
          <span className="small" title="Érték a befizetett összeghez képest">
            {fmtSigned(gain, fmtCompact)} ({fmtPct((gain / investedHUF!) * 100)}) a befizetéshez
          </span>
        )}
      </td>
      <td />
    </tr>
  );
}

export default function Holdings() {
  const { data, summary, update } = useApp();
  const [qtyFor, setQtyFor] = useState<Position | null>(null);
  const [filter, setFilter] = useState<Filter>(() => (sessionStorage.getItem('holdings.filter') as Filter) || 'all');
  if (!data || !summary) return null;

  const setF = (f: Filter) => {
    setFilter(f);
    sessionStorage.setItem('holdings.filter', f);
  };
  const accById = new Map(data.accounts.map((a) => [a.id, a]));
  const plat = (accountId: string) => accById.get(accountId)?.platformId ?? '?';

  // minden tétel egy listában: pozíciók + állampapírok + készpénz
  const all: Row[] = [
    ...summary.positions.map((p) => ({
      key: p.key, cls: p.cls, platformId: p.platformId, label: p.assetId, sub: p.assetName, account: p.accountName,
      currency: p.currency, value: p.value, valueHUF: p.valueHUF, cost: p.costBasis, costHUF: p.costHUF, pos: p,
    })),
    ...data.bonds.map((b) => {
      const v = b.marketValue ?? b.principal;
      return {
        key: b.id, cls: 'bond' as const, platformId: plat(b.accountId), label: b.name,
        sub: [b.rate != null ? `${b.rate}% kamat` : null, b.maturity ? `lejárat: ${b.maturity}` : null].filter(Boolean).join(' · ') || 'Állampapír',
        account: accById.get(b.accountId)?.name ?? '', currency: b.currency, value: v, valueHUF: toHUF(v, b.currency, summary.fx),
        cost: b.principal, costHUF: toHUF(b.principal, b.currency, summary.fx),
      };
    }),
    ...data.cash.map((c) => ({
      key: c.id, cls: 'cash' as const, platformId: plat(c.accountId), label: `Készpénz (${c.currency})`, sub: c.note ?? '',
      account: accById.get(c.accountId)?.name ?? '', currency: c.currency, value: c.amount, valueHUF: toHUF(c.amount, c.currency, summary.fx),
      cost: c.amount, costHUF: toHUF(c.amount, c.currency, summary.fx),
    })),
  ];
  const rows = filter === 'all' ? all : all.filter((r) => r.cls === filter);
  const groups = data.platforms
    .map((pl) => ({ pl, rows: rows.filter((r) => r.platformId === pl.id).sort((a, b) => b.valueHUF - a.valueHUF) }))
    .filter((g) => g.rows.length);

  const total = rows.reduce((s, r) => s + r.valueHUF, 0);
  const totalCost = rows.reduce((s, r) => s + r.costHUF, 0);
  const hasPos = rows.some((r) => r.pos);
  const totalPnl = hasPos ? rows.reduce((s, r) => s + (r.pos?.pnlHUF ?? 0), 0) : null;
  const totalDay = hasPos ? rows.reduce((s, r) => s + (r.pos?.dayChangeHUF ?? 0), 0) : null;
  const accOptions: [string, string][] = data.accounts.map((a) => [a.id, a.name]);
  const pnlCls = (v: number | null | undefined) => `num ${v == null ? 'muted' : v >= 0 ? 'good' : 'bad'}`;

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Befektetések</h1>
          <div className="muted small">Minden befektetésed platformonként · a lakást az Ingatlan oldalon találod</div>
        </div>
        <a className="btn" href="#/tranzakciok">+ Vétel / eladás rögzítése</a>
      </div>

      <div className="filter-chips" role="tablist" aria-label="Szűrés eszköztípusra">
        {(['all', ...CLASS_ORDER] as Filter[]).map((f, i) => {
          const v = f === 'all' ? summary.liquidHUF : summary.byClass[f];
          const n = f === 'all' ? all.length : all.filter((r) => r.cls === f).length;
          if (f !== 'all' && !n) return null;
          return (
            <button key={f} role="tab" aria-selected={filter === f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setF(f)}>
              {f !== 'all' && <span className="swatch" style={{ background: SERIES[i - 1] }} />}
              <span>{f === 'all' ? 'Összes' : CLASS_LABEL[f]}</span>
              <span className="chip-val">{fmtCompact(v)}</span>
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Eszköz</th>
                <th className="num">Darab</th>
                <th className="num">Átlagár</th>
                <th className="num">Árfolyam</th>
                <th className="num">Befektetve</th>
                <th className="num">Érték</th>
                <th className="num">Érték (Ft)</th>
                <th className="num">Hozam (Ft)</th>
                <th className="num">Hozam %</th>
                <th className="num">Mai</th>
              </tr>
            </thead>
            {groups.map(({ pl, rows }) => (
              <tbody key={pl.id}>
                <PlatformRow
                  name={pl.name}
                  investedHUF={filter === 'all' ? pl.investedHUF ?? null : null}
                  costHUF={rows.reduce((s, r) => s + r.costHUF, 0)}
                  valueHUF={rows.reduce((s, r) => s + r.valueHUF, 0)}
                />
                {rows.map((r) => {
                  const p = r.pos;
                  return (
                    <tr key={r.key}>
                      <td>
                        <div>
                          <b>{r.label}</b> <span className="muted small">{r.account}</span>
                        </div>
                        <div className="small muted">
                          {r.sub}
                          {r.cls === 'bond' && <> · <a href="#/allampapirok">szerkesztés</a></>}
                        </div>
                      </td>
                      <td className="num">
                        {!p ? (
                          '–'
                        ) : p.qty == null ? (
                          <button className="sm" onClick={() => setQtyFor(p)}>
                            <span className="badge warn">hiányzik</span> megadom
                          </button>
                        ) : (
                          fmtNum(p.qty, 4)
                        )}
                      </td>
                      <td className="num">{p?.avgCost == null ? '–' : fmtCcy(p.avgCost, p.currency)}</td>
                      <td className="num">{!p ? '–' : p.price == null ? <span className="badge warn">nincs ár</span> : fmtCcy(p.price, p.currency)}</td>
                      <td className="num">
                        {fmtCcy(r.cost, r.currency)}
                        {r.currency !== 'HUF' && <div className="small muted">≈ {fmtCompact(r.costHUF)}</div>}
                      </td>
                      <td className="num">{fmtCcy(r.value, r.currency)}</td>
                      <td className="num">
                        {fmtHUF(r.valueHUF)} {p?.estimated && <div className="small muted">beszerzési értéken</div>}
                      </td>
                      <td className={pnlCls(p?.pnlHUF)}>{fmtSigned(p?.pnlHUF, fmtCompact)}</td>
                      <td className={pnlCls(p?.pnlPct)}>{fmtPct(p?.pnlPct)}</td>
                      <td className={pnlCls(p?.dayChangeHUF)}>{fmtSigned(p?.dayChangeHUF, fmtCompact)}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <td colSpan={4}>Összesen{filter !== 'all' && ` (${CLASS_LABEL[filter]})`}</td>
                <td className="num">{fmtCompact(totalCost)}</td>
                <td />
                <td className="num">{fmtHUF(total)}</td>
                <td className={pnlCls(totalPnl)}>{fmtSigned(totalPnl, fmtCompact)}</td>
                <td />
                <td className={pnlCls(totalDay)}>{fmtSigned(totalDay, fmtCompact)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>
          „Befektetve”: a vételi árak összege az eszköz devizájában (≈ mai árfolyamon forintban). A platform-sorban a „befizetve” az a forintösszeg,
          amit az adott platformra összesen utaltál – ezt a Beállítások → Platformok táblában írhatod át. A hozam a vételi árakhoz képest, az eszköz
          devizájában számolva; a becsült tételek nem számítanak bele.
        </div>
      </div>

      {(filter === 'all' || filter === 'cash') && (
        <div className="card">
          <div className="card-head">
            <h2>Készpénz a számlákon – szerkesztés</h2>
            <span className="muted small">{fmtHUF(summary.cashHUF)}</span>
          </div>
          <EditableTable<CashBalance>
            rows={data.cash}
            rowKey={(r) => r.id}
            addLabel="Egyenleg"
            makeNew={() => ({ id: uid(), accountId: data.accounts[0]?.id ?? '', currency: 'EUR', amount: 0 })}
            onChange={(rows) => update((d) => ({ ...d, cash: rows }))}
            cols={[
              { key: 'accountId', label: 'Számla', type: 'select', options: accOptions },
              { key: 'currency', label: 'Deviza', type: 'select', options: [['HUF', 'HUF'], ['EUR', 'EUR'], ['USD', 'USD']], width: 90 },
              { key: 'amount', label: 'Összeg', type: 'number', render: (r) => fmtCcy(r.amount, r.currency) },
              { key: 'note', label: 'Megjegyzés', type: 'text' },
            ]}
          />
        </div>
      )}

      {summary.closedPositions.filter((p) => filter === 'all' || p.cls === filter).length > 0 && (
        <div className="card">
          <div className="card-head">
            <h2>Lezárt pozíciók</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Eszköz</th>
                  <th>Számla</th>
                  <th className="num">Realizált eredmény</th>
                </tr>
              </thead>
              <tbody>
                {summary.closedPositions
                  .filter((p) => filter === 'all' || p.cls === filter)
                  .map((p) => (
                    <tr key={p.key}>
                      <td><b>{p.assetId}</b></td>
                      <td className="muted">{p.accountName}</td>
                      <td className={`num ${p.realized >= 0 ? 'good' : 'bad'}`}>{fmtSigned(p.realized, (x) => fmtCcy(x, p.currency))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {qtyFor && <QtyModal pos={qtyFor} onClose={() => setQtyFor(null)} />}
    </div>
  );
}
