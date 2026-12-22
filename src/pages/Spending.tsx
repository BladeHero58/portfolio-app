import { useApp } from '../state';
import type { SpendingMonth } from '../types';
import { EditableTable } from '../components/EditableTable';
import { MonthlyBars } from '../components/charts';
import { SERIES, Tile } from '../components/ui';
import { fmtCompact, fmtHUF } from '../format';
import { nextMonth } from './Business';

export default function Spending() {
  const { data, update } = useApp();
  if (!data) return null;
  const rows = [...data.spending].sort((a, b) => a.month.localeCompare(b.month));
  const last12 = rows.slice(-12);
  const avg = (k: keyof SpendingMonth) => (last12.length ? last12.reduce((s, r) => s + Number(r[k] || 0), 0) / last12.length : 0);
  const totalInvested = rows.reduce((s, r) => s + r.invested, 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Havi költés</h1>
          <div className="muted small">Kiadások és befektetésre félretett összegek havonta</div>
        </div>
      </div>
      <div className="grid g4">
        <Tile label="Átlagos havi költség" value={fmtCompact(avg('cost') + avg('cash'))} sub="utolsó 12 rögzített hónap, kp-val" />
        <Tile label="Átlagos havi befektetés" value={fmtCompact(avg('invested'))} sub="utolsó 12 rögzített hónap" />
        <Tile label="Összes befektetett" value={fmtCompact(totalInvested)} sub={`${rows.length} hónap alatt`} />
        <Tile label="Utolsó rögzített hónap" value={rows.length ? rows[rows.length - 1].month.replace('-', '. ') + '.' : '–'} />
      </div>
      <div className="card">
        <div className="card-head"><h2>Költés és befektetés havonta</h2></div>
        <MonthlyBars
          rows={rows.map((r) => ({ ...r, spent: r.cost + r.cash })) as any}
          series={[
            { key: 'spent', label: 'Költés (kp-val)', color: SERIES[1] },
            { key: 'invested', label: 'Befektetés', color: SERIES[0] },
          ]}
        />
      </div>
      <div className="card">
        <EditableTable<SpendingMonth>
          rows={data.spending}
          rowKey={(r) => r.month}
          addLabel="Hónap"
          sortRows={(a, b) => b.month.localeCompare(a.month)}
          makeNew={() => ({ month: nextMonth(data.spending), cost: 0, cash: 0, invested: 0, businessTax: 0 })}
          onChange={(r) => update((d) => ({ ...d, spending: r }))}
          cols={[
            { key: 'month', label: 'Hónap', type: 'month' },
            { key: 'cost', label: 'Költség', type: 'number', render: (r) => fmtHUF(r.cost) },
            { key: 'cash', label: 'Kp költés', type: 'number', render: (r) => fmtHUF(r.cash) },
            { key: 'invested', label: 'Befektetés', type: 'number', render: (r) => fmtHUF(r.invested) },
            { key: 'businessTax', label: 'Vállalkozás adó', type: 'number', render: (r) => fmtHUF(r.businessTax) },
          ]}
        />
      </div>
    </div>
  );
}
