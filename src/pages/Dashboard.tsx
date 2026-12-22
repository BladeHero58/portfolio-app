import { useMemo, useState } from 'react';
import { useApp } from '../state';
import { CLASS_LABEL, CLASS_ORDER, snapshotNetWorth, tbszDates } from '../calc';
import { Seg, SegBar, SERIES, ShareTable, Tile, type SegItem } from '../components/ui';
import { ValueHistoryChart } from '../components/charts';
import { fmtCompact, fmtDate, fmtDateTime, fmtHUF, fmtPct, fmtSigned, todayISO } from '../format';

export function useAllocation() {
  const { data, summary } = useApp();
  return useMemo(() => {
    if (!data || !summary) return { byClass: [] as SegItem[], byPlatform: [] as SegItem[] };
    const byClass = CLASS_ORDER.map((c, i) => ({ key: c, label: CLASS_LABEL[c], value: summary.byClass[c], color: SERIES[i] }));
    // a platform színe a platform sorrendjéhez kötött (nem a nagyságához) – szűréskor sem változik
    const byPlatform = data.platforms
      .map((p, i) => ({ key: p.id, label: p.name, value: summary.byPlatform[p.id] ?? 0, color: SERIES[i % 8] }))
      .sort((a, b) => b.value - a.value);
    return { byClass, byPlatform };
  }, [data, summary]);
}

export function useHistoryRows(includeLive = true) {
  const { data, summary } = useApp();
  return useMemo(() => {
    if (!data) return [];
    const rows = data.snapshots.map((s) => ({
      date: s.date,
      liquid: s.liquidHUF,
      net: snapshotNetWorth(s, data.property),
    }));
    if (includeLive && summary) {
      const t = todayISO();
      if (!rows.some((r) => r.date === t)) rows.push({ date: t, liquid: summary.liquidHUF, net: summary.netWorthHUF });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }, [data, summary, includeLive]);
}

export const HISTORY_SERIES = [
  { key: 'net', label: 'Nettó vagyon (lakás nettó tőkéjével)', color: SERIES[0] },
  { key: 'liquid', label: 'Befektetések (lakás nélkül)', color: SERIES[1] },
];

export default function Dashboard() {
  const { data, summary, prices, busy, refreshPrices, createReport, update } = useApp();
  const alloc = useAllocation();
  const history = useHistoryRows();
  const [allocBy, setAllocBy] = useState<'class' | 'platform'>('class');
  if (!data || !summary) return null;

  const snaps = data.snapshots;
  const lastSnap = snaps[snaps.length - 1];
  const sinceLast = lastSnap ? summary.liquidHUF - lastSnap.liquidHUF : null;
  const pnl = summary.liquidHUF - summary.investedHUF;
  const tbsz = data.accounts.filter((a) => a.tbszYear);
  const valueByAccount = new Map<string, number>();
  for (const p of summary.positions) valueByAccount.set(p.accountId, (valueByAccount.get(p.accountId) ?? 0) + p.valueHUF);
  const items = allocBy === 'class' ? alloc.byClass : alloc.byPlatform;

  const onReport = async () => {
    const s = await createReport();
    if (s) window.location.hash = `#/kimutatasok/${s.id}`;
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Áttekintés</h1>
          <div className="muted small">Árfolyamok: {fmtDateTime(prices?.updatedAt)} · EUR/HUF {prices?.fx.EURHUF?.toFixed(2) ?? '–'} · USD/HUF {prices?.fx.USDHUF?.toFixed(2) ?? '–'}</div>
        </div>
        <div className="row actions">
          <button onClick={refreshPrices} disabled={!!busy}>↻ Árfolyamok frissítése</button>
          <button className="primary" onClick={onReport} disabled={!!busy}>▦ Kimutatás készítése</button>
        </div>
      </div>

      {(data.notes?.length || summary.estimatedCount > 0) && (
        <div className="note">
          <div className="row">
            <b>Teendők az adatokkal</b>
            <span className="spacer" />
            {!!data.notes?.length && (
              <button className="sm ghost" onClick={() => update((d) => ({ ...d, notes: [] }))}>Megjegyzések elrejtése</button>
            )}
          </div>
          <ul>
            {summary.estimatedCount > 0 && (
              <li>
                {summary.estimatedCount} pozíciónál hiányzik a darabszám, ezeket beszerzési értéken számolom –{' '}
                <a href="#/befektetesek">add meg itt</a>.
              </li>
            )}
            {data.notes?.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      )}

      <div className="grid g4">
        <div className="span2">
          <Tile
            hero
            label="Nettó vagyon"
            value={fmtHUF(summary.netWorthHUF)}
            sub="Befektetések + lakás becsült értéke − hiteltartozás"
          />
        </div>
        <Tile
          label="Befektetések (lakás nélkül)"
          value={fmtCompact(summary.liquidHUF)}
          delta={sinceLast != null ? `${fmtSigned(sinceLast, fmtCompact)} a ${fmtDate(lastSnap.date)}-i kimutatás óta` : undefined}
          deltaGood={sinceLast == null ? null : sinceLast >= 0}
        />
        <Tile
          label="Mai változás"
          value={fmtSigned(summary.dayChangeHUF, fmtCompact)}
          delta={summary.liquidHUF ? fmtPct((summary.dayChangeHUF / summary.liquidHUF) * 100) : undefined}
          deltaGood={summary.dayChangeHUF === 0 ? null : summary.dayChangeHUF > 0}
        />
      </div>
      <div className="grid g4">
        <Tile label="Lakás nettó tőke" value={fmtCompact(summary.property.equity)} sub={`${fmtCompact(summary.property.value)} érték − ${fmtCompact(summary.property.loanBalance)} hitel`} />
        <Tile label="Befizetett összeg (platformok)" value={fmtCompact(summary.investedHUF)} sub="Amit eddig a befektetési számlákra tettél" />
        <Tile
          label="Hozam a befizetéshez képest"
          value={fmtSigned(pnl, fmtCompact)}
          delta={summary.investedHUF ? fmtPct((pnl / summary.investedHUF) * 100) : undefined}
          deltaGood={pnl >= 0}
        />
        <Tile label="Állampapír + készpénz" value={fmtCompact(summary.bondsHUF + summary.cashHUF)} sub={`${fmtCompact(summary.bondsHUF)} állampapír · ${fmtCompact(summary.cashHUF)} készpénz`} />
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Vagyon alakulása</h2>
          <span className="muted small">{snaps.length} havi pillanatkép + mai érték</span>
        </div>
        <ValueHistoryChart rows={history} series={HISTORY_SERIES} markers={[{ date: data.property.purchaseDate, label: 'Lakásvásárlás' }]} />
        <div className="small muted" style={{ marginTop: 6 }}>
          A lakásvásárlás előtt a két görbe azonos. Utána a nettó vagyon a lakás becsült értékét (mínusz a hitelt) is tartalmazza.
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-head">
            <h2>Megoszlás</h2>
            <Seg value={allocBy} onChange={setAllocBy} options={[['class', 'Eszköztípus'], ['platform', 'Platform']]} />
          </div>
          <SegBar items={items} />
          <div style={{ marginTop: 12 }}>
            <ShareTable items={items} />
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>A lakás nélkül. Pénznem szerint: HUF {fmtCompact(summary.byCcy.HUF)} · EUR {fmtCompact(summary.byCcy.EUR)} · USD {fmtCompact(summary.byCcy.USD)}</div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Legnagyobb pozíciók</h2>
            <a href="#/befektetesek" className="small">Összes →</a>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Eszköz</th>
                  <th>Számla</th>
                  <th className="num">Érték</th>
                  <th className="num">Hozam</th>
                </tr>
              </thead>
              <tbody>
                {summary.positions.slice(0, 8).map((p) => (
                  <tr key={p.key}>
                    <td>
                      <b>{p.assetId}</b> {p.estimated && <span className="badge warn">becsült</span>}
                    </td>
                    <td className="muted">{p.accountName}</td>
                    <td className="num">{fmtCompact(p.valueHUF)}</td>
                    <td className={`num ${p.pnlPct == null ? 'muted' : p.pnlPct >= 0 ? 'good' : 'bad'}`}>{fmtPct(p.pnlPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Platformonként: befizetve és érték</h2>
          <span className="muted small">a befizetett összegeket a Beállítások → Platformok alatt írhatod át</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Platform</th>
                <th className="num">Befizetve</th>
                <th className="num">Jelenlegi érték</th>
                <th className="num">Hozam</th>
                <th className="num">Hozam %</th>
                <th className="num">Arány</th>
              </tr>
            </thead>
            <tbody>
              {data.platforms
                .map((p) => ({ p, v: summary.byPlatform[p.id] ?? 0, inv: p.investedHUF ?? 0 }))
                .filter((x) => x.v || x.inv)
                .sort((a, b) => b.v - a.v)
                .map(({ p, v, inv }) => {
                  const g = inv ? v - inv : null;
                  return (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td className="num">{inv ? fmtHUF(inv) : <span className="muted">–</span>}</td>
                      <td className="num">{fmtHUF(v)}</td>
                      <td className={`num ${g == null ? 'muted' : g >= 0 ? 'good' : 'bad'}`}>{fmtSigned(g, fmtCompact)}</td>
                      <td className={`num ${g == null ? 'muted' : g >= 0 ? 'good' : 'bad'}`}>{g == null ? '–' : fmtPct((g / inv) * 100)}</td>
                      <td className="num muted">{summary.liquidHUF ? ((v / summary.liquidHUF) * 100).toFixed(1) + '%' : '–'}</td>
                    </tr>
                  );
                })}
            </tbody>
            <tfoot>
              <tr>
                <td>Összesen (lakás nélkül)</td>
                <td className="num">{fmtHUF(summary.investedHUF)}</td>
                <td className="num">{fmtHUF(summary.liquidHUF)}</td>
                <td className={`num ${pnl >= 0 ? 'good' : 'bad'}`}>{fmtSigned(pnl, fmtCompact)}</td>
                <td className={`num ${pnl >= 0 ? 'good' : 'bad'}`}>{summary.investedHUF ? fmtPct((pnl / summary.investedHUF) * 100) : '–'}</td>
                <td />
              </tr>
              <tr>
                <td>Lakás</td>
                <td className="num">{fmtHUF(data.property.downPayment)} <span className="small muted">önerő</span></td>
                <td className="num">{fmtHUF(summary.property.equity)} <span className="small muted">nettó tőke</span></td>
                <td className={`num ${summary.property.equity >= data.property.downPayment ? 'good' : 'bad'}`}>{fmtSigned(summary.property.equity - data.property.downPayment, fmtCompact)}</td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {tbsz.length > 0 && (
        <div className="card">
          <div className="card-head">
            <h2>TBSZ számlák</h2>
            <span className="muted small">gyűjtőév + 3 év után 10% adó, + 5 év után adómentes</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Számla</th>
                  <th className="num">Érték</th>
                  <th>10% adóval felvehető</th>
                  <th>Adómentes</th>
                  <th>Állapot</th>
                </tr>
              </thead>
              <tbody>
                {tbsz.map((a) => {
                  const d = tbszDates(a.tbszYear!);
                  const today = todayISO();
                  const status = today > d.taxFree ? ['Adómentes', 'good'] : today > d.partial ? ['10% adóval', ''] : ['Lekötve', 'muted'];
                  return (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      <td className="num">{fmtCompact(valueByAccount.get(a.id) ?? 0)}</td>
                      <td>{fmtDate(d.partial)} után</td>
                      <td>{fmtDate(d.taxFree)} után</td>
                      <td className={status[1]}>{status[0]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
