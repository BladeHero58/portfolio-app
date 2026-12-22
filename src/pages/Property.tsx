import { useMemo, useState } from 'react';
import { useApp } from '../state';
import { loanBalanceAt } from '../calc';
import type { DatedAmount, Property, Valuation } from '../types';
import { EditableTable } from '../components/EditableTable';
import { SimpleLine } from '../components/charts';
import { SERIES, Tile } from '../components/ui';
import { fmtCompact, fmtDate, fmtHUF, fmtPct, todayISO, uid } from '../format';

export default function PropertyPage() {
  const { data, summary, update } = useApp();
  const [tab, setTab] = useState<'rent' | 'cost' | 'value' | 'loan'>('rent');
  const p = data?.property;

  const schedule = useMemo(() => {
    if (!p) return [];
    const [y, m] = p.loan.firstPayment.split('-').map(Number);
    const rows: { x: string; y: number }[] = [];
    for (let i = -1; i <= p.loan.termMonths; i += 3) {
      const d = new Date(y, m - 1 + i, 15);
      const bal = loanBalanceAt(p, d).balance;
      rows.push({ x: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, y: Math.round(bal) });
      if (bal <= 0) break;
    }
    return rows;
  }, [p]);

  if (!data || !summary || !p) return null;
  const st = summary.property;
  const setP = (fn: (x: Property) => Property) => update((d) => ({ ...d, property: fn(d.property) }));
  const yearRent = p.rents.filter((r) => r.date >= `${new Date().getFullYear()}-01-01`).reduce((s, r) => s + r.amount, 0);
  const now = todayISO().slice(0, 7);
  const todayX = schedule.reduce((best, r) => (r.x <= now ? r.x : best), schedule[0]?.x);
  const monthlyCF = p.monthlyRent - p.loan.monthlyPayment;

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>{p.name}</h1>
          <div className="muted small">Vásárlás: {fmtDate(p.purchaseDate)} · vételár {fmtHUF(p.purchasePrice)} · önerő {fmtHUF(p.downPayment)}</div>
        </div>
      </div>

      <div className="grid g4">
        <Tile label="Becsült piaci érték" value={fmtCompact(st.value)} sub={st.valueDate ? `${fmtDate(st.valueDate)} szerint` : 'vételár'} />
        <Tile label="Hiteltartozás (számolt)" value={fmtCompact(st.loanBalance)} sub={`${st.paymentsMade} / ${p.loan.termMonths} törlesztés`} />
        <Tile label="Nettó tőke a lakásban" value={fmtCompact(st.equity)} deltaGood={st.equity >= p.downPayment} delta={`${fmtCompact(st.equity - p.downPayment)} az önerőhöz képest`} />
        <Tile
          label="Bruttó bérleti hozam"
          value={fmtPct(st.grossYieldPct, false)}
          sub={`${fmtHUF(p.monthlyRent)}/hó bérleti díj · havi cash-flow a törlesztő után: ${monthlyCF >= 0 ? '+' : '−'}${fmtHUF(Math.abs(monthlyCF))}`}
        />
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-head">
            <h2>Hiteltartozás alakulása</h2>
            <span className="muted small">{p.loan.bank} · {p.loan.rate}% · {fmtHUF(p.loan.monthlyPayment)}/hó</span>
          </div>
          <SimpleLine rows={schedule} color={SERIES[0]} label="Hiteltartozás" todayX={todayX} />
          <div className="small muted">
            Számolt érték a törlesztőrészletből. Ha a bank pontos egyenleget küld, add meg a „Hitel” fülön, és onnantól abból számolok.
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Bevételek és kiadások</h2></div>
          <table>
            <tbody>
              <tr><td>Bérleti díjak összesen</td><td className="num good">{fmtHUF(st.rentTotal)}</td></tr>
              <tr><td>Ebből idén</td><td className="num">{fmtHUF(yearRent)}</td></tr>
              <tr><td>Költségek összesen</td><td className="num bad">{fmtHUF(st.costTotal)}</td></tr>
              <tr><td>Befizetett törlesztők (kb.)</td><td className="num">{fmtHUF(st.paymentsMade * p.loan.monthlyPayment)}</td></tr>
              <tr><td>Saját pénz összesen (önerő + költség + törlesztő − bérleti díj)</td><td className="num"><b>{fmtHUF(p.downPayment + st.costTotal + st.paymentsMade * p.loan.monthlyPayment - st.rentTotal)}</b></td></tr>
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 8 }}>
            Tipp: a piaci értékhez nézd meg az ingatlan.com-on a környékbeli hasonló lakások négyzetméterárát, és vidd fel az „Értékbecslés” fülön.
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="seg">
            {([['rent', 'Bérleti díjak'], ['cost', 'Költségek'], ['value', 'Értékbecslés'], ['loan', 'Hitel és alapadatok']] as const).map(([k, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
        </div>
        {tab === 'rent' && (
          <EditableTable<DatedAmount>
            rows={p.rents}
            rowKey={(r) => r.id}
            addLabel="Bérleti díj"
            sortRows={(a, b) => b.date.localeCompare(a.date)}
            makeNew={() => ({ id: uid(), date: todayISO(), amount: p.monthlyRent })}
            onChange={(rows) => setP((x) => ({ ...x, rents: rows }))}
            cols={[
              { key: 'date', label: 'Dátum', type: 'date' },
              { key: 'amount', label: 'Összeg', type: 'number', render: (r) => fmtHUF(r.amount) },
              { key: 'note', label: 'Megjegyzés (pl. bérlő neve)', type: 'text' },
            ]}
          />
        )}
        {tab === 'cost' && (
          <EditableTable<DatedAmount>
            rows={p.costs}
            rowKey={(r) => r.id}
            addLabel="Költség"
            sortRows={(a, b) => b.date.localeCompare(a.date)}
            makeNew={() => ({ id: uid(), date: todayISO(), amount: 0, category: 'Közös költség' })}
            onChange={(rows) => setP((x) => ({ ...x, costs: rows }))}
            cols={[
              { key: 'date', label: 'Dátum', type: 'date' },
              { key: 'category', label: 'Kategória', type: 'text' },
              { key: 'amount', label: 'Összeg', type: 'number', render: (r) => fmtHUF(r.amount) },
              { key: 'note', label: 'Megjegyzés', type: 'text' },
            ]}
          />
        )}
        {tab === 'value' && (
          <EditableTable<Valuation & { id?: string }>
            rows={p.valuations}
            rowKey={(r) => r.date + (r.note ?? '')}
            addLabel="Értékbecslés"
            sortRows={(a, b) => b.date.localeCompare(a.date)}
            makeNew={() => ({ date: todayISO(), value: st.value, note: '' })}
            onChange={(rows) => setP((x) => ({ ...x, valuations: rows.map(({ date, value, note }) => ({ date, value, note })) }))}
            cols={[
              { key: 'date', label: 'Dátum', type: 'date' },
              { key: 'value', label: 'Becsült érték', type: 'number', render: (r) => fmtHUF(r.value) },
              { key: 'note', label: 'Forrás', type: 'text', placeholder: 'pl. ingatlan.com, 14 hirdetés átlaga' },
            ]}
          />
        )}
        {tab === 'loan' && (
          <div className="stack">
            <div className="grid g3">
              {(
                [
                  ['Lakás neve', 'name', 'text', p.name, (v: string) => setP((x) => ({ ...x, name: v }))],
                  ['Vételár (Ft)', 'pp', 'number', p.purchasePrice, (v: string) => setP((x) => ({ ...x, purchasePrice: Number(v) }))],
                  ['Önerő (Ft)', 'dp', 'number', p.downPayment, (v: string) => setP((x) => ({ ...x, downPayment: Number(v) }))],
                  ['Havi bérleti díj (Ft)', 'mr', 'number', p.monthlyRent, (v: string) => setP((x) => ({ ...x, monthlyRent: Number(v) }))],
                  ['Hitel összege (Ft)', 'lp', 'number', p.loan.principal, (v: string) => setP((x) => ({ ...x, loan: { ...x.loan, principal: Number(v) } }))],
                  ['Kamat (%)', 'lr', 'number', p.loan.rate, (v: string) => setP((x) => ({ ...x, loan: { ...x.loan, rate: Number(v) } }))],
                  ['Futamidő (hónap)', 'lt', 'number', p.loan.termMonths, (v: string) => setP((x) => ({ ...x, loan: { ...x.loan, termMonths: Number(v) } }))],
                  ['Havi törlesztő (Ft)', 'lm', 'number', p.loan.monthlyPayment, (v: string) => setP((x) => ({ ...x, loan: { ...x.loan, monthlyPayment: Number(v) } }))],
                  ['Első törlesztés (hónap)', 'lf', 'month', p.loan.firstPayment, (v: string) => setP((x) => ({ ...x, loan: { ...x.loan, firstPayment: v } }))],
                ] as const
              ).map(([label, k, type, val, set]) => (
                <label className="field" key={k}>
                  {label}
                  <input type={type} defaultValue={val} onBlur={(e) => e.target.value !== String(val) && set(e.target.value)} />
                </label>
              ))}
            </div>
            <div>
              <h3 style={{ margin: '8px 0' }}>Banki egyenleg-adatok</h3>
              <EditableTable<{ id: string; date: string; balance: number }>
                rows={p.loan.balanceChecks.map((c) => ({ ...c, id: c.date }))}
                rowKey={(r) => r.id}
                addLabel="Egyenleg a banktól"
                empty="Még nincs – a tartozás a törlesztőrészletből számolódik"
                makeNew={() => ({ id: 'new', date: todayISO(), balance: Math.round(st.loanBalance) })}
                onChange={(rows) => setP((x) => ({ ...x, loan: { ...x.loan, balanceChecks: rows.map(({ date, balance }) => ({ date, balance })) } }))}
                cols={[
                  { key: 'date', label: 'Dátum', type: 'date' },
                  { key: 'balance', label: 'Fennálló tőketartozás', type: 'number', render: (r) => fmtHUF(r.balance) },
                ]}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
