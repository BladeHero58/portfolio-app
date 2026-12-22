import { useApp } from '../state';
import type { Bond } from '../types';
import { toHUF } from '../calc';
import { EditableTable } from '../components/EditableTable';
import { Tile } from '../components/ui';
import { fmtCcy, fmtCompact, fmtDate, fmtHUF, fmtPct, uid } from '../format';

export default function Bonds() {
  const { data, summary, update } = useApp();
  if (!data || !summary) return null;
  const fx = summary.fx;
  const yearlyInterest = data.bonds.reduce((s, b) => s + (b.rate ? toHUF(b.principal, b.currency, fx) * (b.rate / 100) : 0), 0);
  const missingRate = data.bonds.filter((b) => b.rate == null).length;

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Állampapírok</h1>
          <div className="muted small">
            Ezekre nincs élő árfolyam: az érték a névérték, vagy a megadott piaci érték (pl. amit a Kincstár mutat).
          </div>
        </div>
      </div>
      <div className="grid g3">
        <Tile label="Állampapírok értéke" value={fmtHUF(summary.bondsHUF)} />
        <Tile label="Várható éves kamat" value={fmtCompact(yearlyInterest)} sub={missingRate ? `${missingRate} papírnál nincs megadva kamat` : 'a megadott kamatokkal'} />
        <Tile label="Papírok száma" value={String(data.bonds.length)} />
      </div>
      <div className="card">
        <EditableTable<Bond>
          rows={data.bonds}
          rowKey={(r) => r.id}
          addLabel="Állampapír"
          makeNew={() => ({ id: uid(), accountId: 'akk', name: '', currency: 'HUF', principal: 0, rate: null, maturity: null })}
          onChange={(rows) => update((d) => ({ ...d, bonds: rows }))}
          cols={[
            { key: 'name', label: 'Megnevezés', type: 'text', render: (r) => <b>{r.name}</b> },
            { key: 'currency', label: 'Deviza', type: 'select', options: [['HUF', 'HUF'], ['EUR', 'EUR'], ['USD', 'USD']] },
            { key: 'principal', label: 'Névérték', type: 'number', render: (r) => fmtCcy(r.principal, r.currency) },
            { key: 'rate', label: 'Kamat %', type: 'number', placeholder: 'pl. 6,5', render: (r) => (r.rate == null ? <span className="muted">–</span> : fmtPct(r.rate, false)) },
            { key: 'maturity', label: 'Lejárat', type: 'date', render: (r) => (r.maturity ? fmtDate(r.maturity) : <span className="muted">–</span>) },
            { key: 'marketValue', label: 'Piaci érték', type: 'number', placeholder: 'opcionális', render: (r) => (r.marketValue == null ? <span className="muted">névérték</span> : fmtCcy(r.marketValue, r.currency)) },
            { key: 'note', label: 'Megjegyzés', type: 'text' },
          ]}
          footer={
            <tr>
              <td colSpan={5}>Összesen (Ft)</td>
              <td className="num">{fmtHUF(summary.bondsHUF)}</td>
              <td colSpan={2} />
            </tr>
          }
        />
      </div>
    </div>
  );
}
