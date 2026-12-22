import { useMemo } from 'react';
import { useApp } from '../state';
import { CLASS_LABEL, CLASS_ORDER, snapshotNetWorth } from '../calc';
import type { Snapshot } from '../types';
import { ChangeBars, ValueHistoryChart } from '../components/charts';
import { SegBar, SERIES, ShareTable, Tile } from '../components/ui';
import { fmtCompact, fmtDate, fmtHUF, fmtMonth, fmtPct, fmtSigned } from '../format';
import { HISTORY_SERIES } from './Dashboard';

export default function Reports() {
  const { data, busy, createReport, update } = useApp();
  if (!data) return null;
  const snaps = [...data.snapshots].sort((a, b) => b.date.localeCompare(a.date));

  const onCreate = async () => {
    const s = await createReport();
    if (s) window.location.hash = `#/kimutatasok/${s.id}`;
  };
  const remove = (s: Snapshot) => {
    if (!window.confirm(`Törlöd a ${fmtDate(s.date)}-i kimutatást?`)) return;
    update((d) => ({ ...d, snapshots: d.snapshots.filter((x) => x.id !== s.id) }));
  };

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Kimutatások</h1>
          <div className="muted small">
            Havonta egyszer nyomd meg a gombot: frissíti az árfolyamokat, elmenti a portfólió aktuális értékét, és elkészíti a kimutatást.
          </div>
        </div>
        <div className="actions">
          <button className="primary" onClick={onCreate} disabled={!!busy}>▦ Kimutatás készítése most</button>
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dátum</th>
                <th>Forrás</th>
                <th className="num">Befektetések</th>
                <th className="num">Nettó vagyon</th>
                <th className="num">Változás az előzőhöz</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {snaps.map((s, i) => {
                const prev = snaps[i + 1];
                const ch = prev ? s.liquidHUF - prev.liquidHUF : null;
                return (
                  <tr key={s.id}>
                    <td>
                      <a href={`#/kimutatasok/${s.id}`}><b>{fmtDate(s.date)}</b></a>
                    </td>
                    <td>{s.source === 'app' ? <span className="badge">App</span> : <span className="badge">Excel</span>}</td>
                    <td className="num">{fmtHUF(s.liquidHUF)}</td>
                    <td className="num">{fmtHUF(snapshotNetWorth(s, data.property))}</td>
                    <td className={`num ${ch == null ? 'muted' : ch >= 0 ? 'good' : 'bad'}`}>{fmtSigned(ch, fmtCompact)}</td>
                    <td className="actions">
                      <a className="btn sm" href={`#/kimutatasok/${s.id}`}>Megnyitás</a>{' '}
                      <button className="sm ghost danger" onClick={() => remove(s)} aria-label="Törlés">✕</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ReportView({ id }: { id: string }) {
  const { data } = useApp();
  const ctx = useMemo(() => {
    if (!data) return null;
    const sorted = [...data.snapshots].sort((a, b) => a.date.localeCompare(b.date));
    const idx = sorted.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const s = sorted[idx];
    const upto = sorted.slice(0, idx + 1);
    const prev = sorted[idx - 1];
    const yearAgo = [...upto].reverse().find((x) => x.date <= shiftYear(s.date, -1));
    const history = upto.map((x) => ({ date: x.date, liquid: x.liquidHUF, net: snapshotNetWorth(x, data.property) }));
    // nettó vagyon változása: a lakásvásárlás így nem jelenik meg 18 M-os zuhanásként
    const changes = history.slice(1).map((x, i) => ({ label: fmtMonth(x.date.slice(0, 7)), value: x.net - history[i].net })).slice(-24);
    return { s, prev, yearAgo, history, changes };
  }, [data, id]);

  if (!data) return null;
  if (!ctx) return <div className="card">A kimutatás nem található. <a href="#/kimutatasok">Vissza</a></div>;
  const { s, prev, yearAgo, history, changes } = ctx;
  const net = snapshotNetWorth(s, data.property);
  const ch = prev ? s.liquidHUF - prev.liquidHUF : null;
  const chY = yearAgo ? s.liquidHUF - yearAgo.liquidHUF : null;
  const netPrev = prev ? snapshotNetWorth(prev, data.property) : null;

  const classItems = s.byClass ? CLASS_ORDER.map((c, i) => ({ key: c, label: CLASS_LABEL[c], value: s.byClass?.[c] ?? 0, color: SERIES[i] })) : null;
  const platOrder = data.platforms.map((p) => p.name);
  const platItems = s.byPlatform
    ? Object.entries(s.byPlatform)
        .map(([k, v]) => ({ key: k, label: k, value: v, color: SERIES[Math.max(0, platOrder.indexOf(k)) % 8] }))
        .sort((a, b) => b.value - a.value)
    : null;
  const ccyItems = s.byCcy
    ? (['HUF', 'EUR', 'USD'] as const).map((c, i) => ({
        key: c,
        label: c,
        // az Excel-pillanatképeknél a devizák saját devizában vannak, csak az app-ban HUF
        value: s.source === 'app' ? (s.byCcy?.[c] ?? 0) : 0,
        color: SERIES[i],
      }))
    : null;

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <div className="muted small no-print"><a href="#/kimutatasok">← Kimutatások</a></div>
          <h1>Portfólió kimutatás – {fmtMonth(s.date.slice(0, 7), true)}</h1>
          <div className="muted small">
            Készült: {fmtDate(s.date)}
            {s.fx && ` · EUR/HUF ${s.fx.EURHUF.toFixed(2)} · USD/HUF ${s.fx.USDHUF.toFixed(2)}`}
            {s.source === 'excel' && ' · Excelből importált adat (részletes bontás nélkül)'}
          </div>
        </div>
        <div className="actions row">
          <button onClick={() => window.print()}>⎙ Nyomtatás / PDF</button>
        </div>
      </div>

      <div className="grid g4">
        <div className="span2">
          <Tile
            hero
            label="Nettó vagyon"
            value={fmtHUF(net)}
            delta={netPrev != null ? `${fmtSigned(net - netPrev, fmtCompact)} az előző kimutatás óta` : undefined}
            deltaGood={netPrev == null ? null : net >= netPrev}
          />
        </div>
        <Tile
          label="Befektetések (lakás nélkül)"
          value={fmtCompact(s.liquidHUF)}
          delta={ch != null ? `${fmtSigned(ch, fmtCompact)} (${fmtPct((ch / prev!.liquidHUF) * 100)})` : undefined}
          deltaGood={ch == null ? null : ch >= 0}
          sub={prev ? `előző: ${fmtDate(prev.date)}` : undefined}
        />
        <Tile
          label="Változás egy év alatt"
          value={fmtSigned(chY, fmtCompact)}
          delta={chY != null && yearAgo ? fmtPct((chY / yearAgo.liquidHUF) * 100) : 'nincs egy évvel korábbi adat'}
          deltaGood={chY == null ? null : chY >= 0}
          sub="a befizetésekkel együtt"
        />
      </div>

      {s.propertyValueHUF != null && (
        <div className="grid g4">
          <Tile label="Lakás becsült értéke" value={fmtCompact(s.propertyValueHUF)} />
          <Tile label="Hiteltartozás" value={fmtCompact(s.loanBalanceHUF)} />
          <Tile label="Lakás nettó tőke" value={fmtCompact((s.propertyValueHUF ?? 0) - (s.loanBalanceHUF ?? 0))} />
          <Tile
            label="Hozam a befizetéshez képest"
            value={s.investedHUF ? fmtSigned(s.liquidHUF - s.investedHUF, fmtCompact) : '–'}
            delta={s.investedHUF ? fmtPct(((s.liquidHUF - s.investedHUF) / s.investedHUF) * 100) : undefined}
            deltaGood={s.investedHUF ? s.liquidHUF >= s.investedHUF : null}
          />
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Vagyon alakulása</h2></div>
        <ValueHistoryChart rows={history} series={HISTORY_SERIES} markers={[{ date: data.property.purchaseDate, label: 'Lakásvásárlás' }]} height={280} />
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Havi változás – nettó vagyon</h2>
          <span className="muted small">két kimutatás közti különbség, a befizetésekkel együtt (utolsó 24)</span>
        </div>
        <ChangeBars rows={changes} />
      </div>

      {(classItems || platItems) && (
        <div className="grid g2">
          {classItems && (
            <div className="card">
              <div className="card-head"><h2>Eszköztípus szerint</h2></div>
              <SegBar items={classItems} />
              <div style={{ marginTop: 10 }}><ShareTable items={classItems} /></div>
            </div>
          )}
          {platItems && (
            <div className="card">
              <div className="card-head"><h2>Platform szerint</h2></div>
              <SegBar items={platItems} />
              <div style={{ marginTop: 10 }}><ShareTable items={platItems} /></div>
            </div>
          )}
        </div>
      )}

      {ccyItems && s.source === 'app' && (
        <div className="card">
          <div className="card-head"><h2>Pénznem szerint</h2></div>
          <SegBar items={ccyItems} />
        </div>
      )}
      {s.source === 'excel' && s.byCcy && (
        <div className="card">
          <div className="card-head"><h2>Pénznemenként (saját devizában)</h2></div>
          <div className="row" style={{ gap: 32 }}>
            <div>USD: <b>{s.byCcy.USD?.toLocaleString('hu-HU') ?? '–'}</b></div>
            <div>EUR: <b>{s.byCcy.EUR?.toLocaleString('hu-HU') ?? '–'}</b></div>
            <div>HUF: <b>{fmtHUF(s.byCcy.HUF)}</b></div>
          </div>
        </div>
      )}

      {s.positions && (
        <div className="card">
          <div className="card-head"><h2>Pozíciók</h2></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Eszköz</th>
                  <th>Számla</th>
                  <th className="num">Érték</th>
                  <th className="num">Arány</th>
                  <th className="num">Hozam</th>
                </tr>
              </thead>
              <tbody>
                {[...s.positions].sort((a, b) => b.valueHUF - a.valueHUF).map((p, i) => (
                  <tr key={i}>
                    <td><b>{p.label}</b></td>
                    <td className="muted">{p.account}</td>
                    <td className="num">{fmtHUF(p.valueHUF)}</td>
                    <td className="num muted">{((p.valueHUF / s.liquidHUF) * 100).toFixed(1)}%</td>
                    <td className={`num ${p.pnlHUF == null ? 'muted' : p.pnlHUF >= 0 ? 'good' : 'bad'}`}>{fmtSigned(p.pnlHUF, fmtCompact)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {s.note && <div className="card"><b>Megjegyzés:</b> {s.note}</div>}
    </div>
  );
}

function shiftYear(iso: string, n: number) {
  return `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;
}
