import { useState } from 'react';
import { useApp } from '../state';
import type { Txn } from '../types';
import { EditableTable } from '../components/EditableTable';
import { fmtCcy, fmtDate, fmtNum, todayISO, uid } from '../format';

export default function Transactions() {
  const { data, update } = useApp();
  const [acc, setAcc] = useState('');
  const [asset, setAsset] = useState('');
  if (!data) return null;

  const accName = new Map(data.accounts.map((a) => [a.id, a.name]));
  const assetById = new Map(data.assets.map((a) => [a.id, a]));
  const ccy = (t: Txn) => assetById.get(t.assetId)?.currency ?? 'EUR';
  const rows = data.transactions.filter((t) => (!acc || t.accountId === acc) && (!asset || t.assetId === asset));

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Tranzakciók</h1>
          <div className="muted small">Minden vétel és eladás. A pozíciók, az átlagárak és a hozamok ebből számolódnak.</div>
        </div>
      </div>
      <div className="card">
        <div className="row" style={{ marginBottom: 6 }}>
          <select value={acc} onChange={(e) => setAcc(e.target.value)}>
            <option value="">Minden számla</option>
            {data.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <select value={asset} onChange={(e) => setAsset(e.target.value)}>
            <option value="">Minden eszköz</option>
            {data.assets.map((a) => (
              <option key={a.id} value={a.id}>{a.id}</option>
            ))}
          </select>
          <span className="muted small">{rows.length} tétel · új eszközt (ticker) a Beállításokban veszel fel</span>
        </div>
        <EditableTable<Txn>
          rows={rows}
          rowKey={(r) => r.id}
          addLabel="Tranzakció"
          sortRows={(a, b) => (b.date || '0').localeCompare(a.date || '0')}
          makeNew={() => ({
            id: uid(),
            date: todayISO(),
            accountId: acc || data.accounts[0].id,
            assetId: asset || data.assets[0].id,
            type: 'buy',
            qty: null,
            price: null,
          })}
          onChange={(next) =>
            update((d) => {
              // a szűrt nézet módosításait visszaillesztjük a teljes listába
              const shown = new Set(rows.map((r) => r.id));
              d.transactions = [...d.transactions.filter((t) => !shown.has(t.id)), ...next];
              return d;
            })
          }
          cols={[
            { key: 'date', label: 'Dátum', type: 'date', render: (r) => fmtDate(r.date) },
            { key: 'accountId', label: 'Számla', type: 'select', options: data.accounts.map((a) => [a.id, a.name]), render: (r) => accName.get(r.accountId) ?? r.accountId },
            { key: 'assetId', label: 'Eszköz', type: 'select', options: data.assets.map((a) => [a.id, `${a.id} – ${a.name}`]), render: (r) => <b>{r.assetId}</b> },
            { key: 'type', label: 'Típus', type: 'select', options: [['buy', 'Vétel'], ['sell', 'Eladás']], render: (r) => (r.type === 'buy' ? 'Vétel' : <span className="bad">Eladás</span>) },
            { key: 'qty', label: 'Darab', type: 'number', render: (r) => (r.qty == null ? <span className="badge warn">ismeretlen</span> : fmtNum(r.qty, 4)) },
            { key: 'price', label: 'Egységár', type: 'number', render: (r) => (r.price == null ? '–' : fmtCcy(r.price, ccy(r))) },
            {
              key: 'amount',
              label: 'Összesen',
              type: 'number',
              placeholder: 'ha nincs darab',
              render: (r) => fmtCcy(r.qty != null && r.price != null ? r.qty * r.price : r.amount ?? null, ccy(r)),
            },
            { key: 'fee', label: 'Díj', type: 'number', render: (r) => (r.fee ? fmtCcy(r.fee, ccy(r)) : '–') },
            { key: 'note', label: 'Megjegyzés', type: 'text', render: (r) => <span className="small muted">{r.note}</span> },
          ]}
        />
      </div>
    </div>
  );
}
