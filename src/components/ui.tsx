import { useState, type ReactNode } from 'react';
import { fmtCompact, fmtHUF } from '../format';

export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
/** a sárga (4.) és az aqua/narancs (2–3.) kitöltésen sötét felirat kell */
const DARK_INK_SLOTS = new Set([3]);

export function Tile({ label, value, delta, deltaGood, hero, sub }: {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  deltaGood?: boolean | null;
  hero?: boolean;
  sub?: ReactNode;
}) {
  return (
    <div className={`card tile ${hero ? 'hero' : ''}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {delta != null && (
        <div className={`delta ${deltaGood == null ? 'muted' : deltaGood ? 'good' : 'bad'}`}>
          {deltaGood != null && <span aria-hidden>{deltaGood ? '▲ ' : '▼ '}</span>}
          {delta}
        </div>
      )}
      {sub && <div className="small muted" style={{ marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export interface SegItem {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Magas szegmentált sáv: egy egész részekre bontva (helyettesíti a tortadiagramot) */
export function SegBar({ items }: { items: SegItem[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0);
  const visible = items.filter((i) => i.value > 0);
  if (!total) return <div className="empty">Nincs adat</div>;
  const h = visible.find((i) => i.key === hover);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="segbar" role="img" aria-label={visible.map((i) => `${i.label}: ${((i.value / total) * 100).toFixed(1)}%`).join(', ')}>
        {visible.map((i) => {
          const pct = (i.value / total) * 100;
          const slot = SERIES.indexOf(i.color);
          return (
            <div
              key={i.key}
              style={{ flex: `${i.value} 0 0`, background: i.color, color: DARK_INK_SLOTS.has(slot) ? '#0b0b0b' : '#fff' }}
              onMouseEnter={() => setHover(i.key)}
              onMouseLeave={() => setHover(null)}
              title={`${i.label}: ${fmtHUF(i.value)} (${pct.toFixed(1)}%)`}
            >
              {pct >= 9 ? `${Math.round(pct)}%` : ''}
            </div>
          );
        })}
      </div>
      <div className="legend">
        {visible.map((i) => (
          <span className="key" key={i.key} style={{ opacity: h && h.key !== i.key ? 0.45 : 1 }}>
            <span className="swatch" style={{ background: i.color }} />
            {i.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Rész-egész táblázat (a sáv táblázatos nézete) */
export function ShareTable({ items }: { items: SegItem[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <table>
      <tbody>
        {items
          .filter((i) => i.value > 0)
          .map((i) => (
            <tr key={i.key}>
              <td>
                <span className="row" style={{ gap: 8 }}>
                  <span className="swatch" style={{ background: i.color }} />
                  {i.label}
                </span>
              </td>
              <td className="num">{fmtCompact(i.value)}</td>
              <td className="num muted" style={{ width: 70 }}>{((i.value / total) * 100).toFixed(1)}%</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

export function Busy({ text }: { text: string }) {
  return (
    <span className="busy">
      <span className="spin" /> {text}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)} role="tab" aria-selected={v === value}>
          {l}
        </button>
      ))}
    </div>
  );
}
