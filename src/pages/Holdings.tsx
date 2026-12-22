import { useState } from 'react';
import { useApp } from '../state';
import type { Position } from '../calc';
import type { CashBalance } from '../types';
import { Modal } from '../components/ui';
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

export default function Holdings() {
  const { data, summary, update } = useApp();
  const [qtyFor, setQtyFor] = useState<Position | null>(null);
  if (!data || !summary) return null;

  const platforms = data.platforms
    .map((pl) => ({ pl, rows: summary.positions.filter((p) => p.platformId === pl.id) }))
    .filter((g) => g.rows.length);

  const accOptions: [string, string][] = data.accounts.map((a) => [a.id, a.name]);
  const totalPnl = summary.positions.reduce((s, p) => s + (p.pnlHUF ?? 0), 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Befektetések</h1>
          <div className="muted small">ETF-ek, részvények és kripto számlánként · az állampapírokat és a lakást külön oldalon találod</div>
        </div>
        <a className="btn" href="#/tranzakciok">+ Vétel / eladás rögzítése</a>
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
                <th className="num">Érték</th>
                <th className="num">Érték (Ft)</th>
                <th className="num">Hozam (Ft)</th>
                <th className="num">Hozam %</th>
                <th className="num">Mai</th>
              </tr>
            </thead>
            {platforms.map(({ pl, rows }) => (
              <tbody key={pl.id}>
                <tr className="group">
                  <td colSpan={5}>{pl.name}</td>
                  <td className="num">{fmtCompact(rows.reduce((s, r) => s + r.valueHUF, 0))}</td>
                  <td colSpan={3} />
                </tr>
                {rows.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <div>
                        <b>{p.assetId}</b> <span className="muted small">{p.accountName}</span>
                      </div>
                      <div className="small muted">{p.assetName}</div>
                    </td>
                    <td className="num">
                      {p.qty == null ? (
                        <button className="sm" onClick={() => setQtyFor(p)}>
                          <span className="badge warn">hiányzik</span> megadom
                        </button>
                      ) : (
                        fmtNum(p.qty, 4)
                      )}
                    </td>
                    <td className="num">{p.avgCost == null ? '–' : fmtCcy(p.avgCost, p.currency)}</td>
                    <td className="num">{p.price == null ? <span className="badge warn">nincs ár</span> : fmtCcy(p.price, p.currency)}</td>
                    <td className="num">{fmtCcy(p.value, p.currency)}</td>
                    <td className="num">
                      {fmtHUF(p.valueHUF)} {p.estimated && <div className="small muted">beszerzési értéken</div>}
                    </td>
                    <td className={`num ${p.pnlHUF == null ? 'muted' : p.pnlHUF >= 0 ? 'good' : 'bad'}`}>{fmtSigned(p.pnlHUF, fmtCompact)}</td>
                    <td className={`num ${p.pnlPct == null ? 'muted' : p.pnlPct >= 0 ? 'good' : 'bad'}`}>{fmtPct(p.pnlPct)}</td>
                    <td className={`num ${p.dayChangeHUF == null ? 'muted' : p.dayChangeHUF >= 0 ? 'good' : 'bad'}`}>{fmtSigned(p.dayChangeHUF, fmtCompact)}</td>
                  </tr>
                ))}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <td colSpan={5}>Összesen</td>
                <td className="num">{fmtHUF(summary.positions.reduce((s, p) => s + p.valueHUF, 0))}</td>
                <td className={`num ${totalPnl >= 0 ? 'good' : 'bad'}`}>{fmtSigned(totalPnl, fmtCompact)}</td>
                <td />
                <td className={`num ${summary.dayChangeHUF >= 0 ? 'good' : 'bad'}`}>{fmtSigned(summary.dayChangeHUF, fmtCompact)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>
          A hozam a vételi árakhoz képest, az eszköz devizájában számolva, majd mai árfolyamon forintosítva. A becsült tételek nem számítanak bele.
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Készpénz a számlákon</h2>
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

      {summary.closedPositions.length > 0 && (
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
                {summary.closedPositions.map((p) => (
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
