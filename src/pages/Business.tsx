import { useApp } from '../state';
import type { BusinessMonth } from '../types';
import { EditableTable } from '../components/EditableTable';
import { MonthlyBars } from '../components/charts';
import { SERIES, Tile } from '../components/ui';
import { fmtCompact, fmtHUF } from '../format';

function nextMonth(rows: { month: string }[]) {
  const last = rows.map((r) => r.month).sort().pop();
  if (!last) return new Date().toISOString().slice(0, 7);
  const [y, m] = last.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
export { nextMonth };

export default function Business() {
  const { data, update } = useApp();
  if (!data) return null;
  const rows = [...data.business].sort((a, b) => a.month.localeCompare(b.month));
  const years = [...new Set(rows.map((r) => r.month.slice(0, 4)))].sort().reverse();
  const sumY = (y: string, k: keyof BusinessMonth) => rows.filter((r) => r.month.startsWith(y)).reduce((s, r) => s + Number(r[k] || 0), 0);

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Vállalkozás</h1>
          <div className="muted small">Havi árbevétel, adó és becsült nyereség</div>
        </div>
      </div>
      <div className="grid g4">
        {years.slice(0, 2).map((y) => (
          <Tile key={y} label={`${y} árbevétel`} value={fmtCompact(sumY(y, 'revenue'))} sub={`nyereség: ${fmtCompact(sumY(y, 'profit'))} · adó: ${fmtCompact(sumY(y, 'tax'))}`} />
        ))}
      </div>
      <div className="card">
        <div className="card-head"><h2>Havi bontás</h2></div>
        <MonthlyBars
          rows={rows as any}
          series={[
            { key: 'revenue', label: 'Árbevétel', color: SERIES[0] },
            { key: 'profit', label: 'Nyereség (becsült)', color: SERIES[2] },
          ]}
        />
      </div>
      <div className="card">
        <EditableTable<BusinessMonth>
          rows={data.business}
          rowKey={(r) => r.month}
          addLabel="Hónap"
          sortRows={(a, b) => b.month.localeCompare(a.month)}
          makeNew={() => ({ month: nextMonth(data.business), revenue: 0, tax: 0, profit: 0 })}
          onChange={(r) => update((d) => ({ ...d, business: r }))}
          cols={[
            { key: 'month', label: 'Hónap', type: 'month' },
            { key: 'revenue', label: 'Árbevétel', type: 'number', render: (r) => fmtHUF(r.revenue) },
            { key: 'tax', label: 'Adó', type: 'number', render: (r) => fmtHUF(r.tax) },
            { key: 'profit', label: 'Nyereség (becsült)', type: 'number', render: (r) => fmtHUF(r.profit) },
          ]}
        />
      </div>
    </div>
  );
}
