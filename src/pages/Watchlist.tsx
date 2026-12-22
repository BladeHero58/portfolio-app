import { useApp } from '../state';
import type { WatchItem } from '../types';
import { EditableTable } from '../components/EditableTable';
import { fmtCcy, fmtPct, uid } from '../format';

export default function Watchlist() {
  const { data, prices, update } = useApp();
  if (!data) return null;
  const q = (s: string) => prices?.quotes[s.trim()];

  return (
    <div className="stack">
      <div className="topbar">
        <div className="title">
          <h1>Figyelőlista</h1>
          <div className="muted small">Osztalékrészvény-elemzéseid élő árfolyammal. Ha a célárat megadod, jelzem, ha alá ment.</div>
        </div>
      </div>
      <div className="card">
        <EditableTable<WatchItem>
          rows={data.watchlist}
          rowKey={(r) => r.id}
          addLabel="Részvény"
          makeNew={() => ({ id: uid(), symbol: '' })}
          onChange={(r) => update((d) => ({ ...d, watchlist: r }))}
          cols={[
            { key: 'symbol', label: 'Ticker', type: 'text', render: (r) => <b>{r.symbol}</b> },
            {
              key: 'targetPrice',
              label: 'Árfolyam / célár',
              type: 'number',
              placeholder: 'célár USD',
              render: (r) => {
                const x = q(r.symbol);
                if (!x) return <span className="muted">–</span>;
                const ch = x.prevClose ? ((x.price - x.prevClose) / x.prevClose) * 100 : null;
                const hit = r.targetPrice != null && x.price <= r.targetPrice;
                return (
                  <div>
                    <div>{fmtCcy(x.price, x.currency)} <span className={`small ${ch == null ? 'muted' : ch >= 0 ? 'good' : 'bad'}`}>{fmtPct(ch)}</span></div>
                    {r.targetPrice != null && (
                      <div className="small">{hit ? <span className="badge warn">✓ célár alatt</span> : <span className="muted">célár {fmtCcy(r.targetPrice, x.currency)}</span>}</div>
                    )}
                  </div>
                );
              },
            },
            { key: 'profile', label: 'Profil', type: 'text', render: (r) => <span className="small">{r.profile}</span> },
            { key: 'divYears', label: 'Osztalékemelés', type: 'text' },
            { key: 'startDiv', label: 'Induló osztalék', type: 'text', render: (r) => <span className="small">{r.startDiv}</span> },
            { key: 'debt', label: 'Adósság', type: 'text', render: (r) => <span className="small">{r.debt}</span> },
            { key: 'coverage', label: 'Fedezettség', type: 'text', render: (r) => <span className="small">{r.coverage}</span> },
            { key: 'maxWeight', label: 'Kitettség', type: 'text', render: (r) => <span className="small">{r.maxWeight}</span> },
            { key: 'note', label: 'Megjegyzés', type: 'text', render: (r) => <span className="small muted">{r.note}</span> },
          ]}
        />
      </div>
    </div>
  );
}
