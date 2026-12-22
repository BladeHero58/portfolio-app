import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import { fmtAxis, fmtDate, fmtHUF, fmtMonth, fmtSigned } from '../format';
import { Seg } from './ui';

/** kerek tengelybeosztás: 1 / 2 / 2,5 / 5 × 10^k lépésköz */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  if (hi === lo) return [0];
  const raw = (hi - lo) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) ticks.push(Math.round(v));
  return ticks;
}
const extent = (rows: Record<string, any>[], keys: string[]) => {
  const vals = rows.flatMap((r) => keys.map((k) => r[k])).filter((v): v is number => typeof v === 'number');
  return [Math.min(...vals, 0), Math.max(...vals, 0)] as const;
};

const AXIS = { stroke: 'var(--axis)', tick: { fill: 'var(--text-secondary)', fontSize: 12 }, tickLine: false };

export interface LineSeries {
  key: string;
  label: string;
  color: string;
}

function TT({ active, payload, label, series, labelFmt }: TooltipProps<number, string> & { series: LineSeries[]; labelFmt: (l: any) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tt">
      <div className="tt-title">{labelFmt(label)}</div>
      {series.map((s) => {
        const p = payload.find((x) => x.dataKey === s.key);
        if (!p || p.value == null) return null;
        return (
          <div className="tt-row" key={s.key}>
            <span className="line-key" style={{ background: s.color }} />
            {s.label}
            <b>{fmtHUF(p.value as number)}</b>
          </div>
        );
      })}
    </div>
  );
}

type Range = '1y' | '3y' | 'all';

/** Értékgörbe időben – 1–2 sorozat, közös tengely (mindkettő HUF) */
export function ValueHistoryChart({ rows, series, markers = [], height = 300 }: {
  rows: ({ date: string } & Record<string, number | string | null>)[];
  series: LineSeries[];
  markers?: { date: string; label: string }[];
  height?: number;
}) {
  const [range, setRange] = useState<Range>('all');
  const data = useMemo(() => {
    const now = Date.now();
    const cut = range === '1y' ? now - 365 * 864e5 : range === '3y' ? now - 3 * 365 * 864e5 : 0;
    return rows.map((r) => ({ ...r, t: new Date(r.date + 'T12:00:00').getTime() })).filter((r) => r.t >= cut);
  }, [rows, range]);
  if (!rows.length) return <div className="empty">Még nincs pillanatkép</div>;
  const last = data[data.length - 1];
  const yTicks = niceTicks(...extent(data, series.map((x) => x.key)));
  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        {series.length > 1 && (
          <div className="legend">
            {series.map((s) => (
              <span key={s.key} className="key">
                <span className="line-key" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
        )}
        <span className="spacer" />
        <Seg value={range} onChange={setRange} options={[['1y', '1 év'], ['3y', '3 év'], ['all', 'Összes']]} />
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(t) => fmtMonth(new Date(t).toISOString().slice(0, 7))}
            minTickGap={40}
            {...AXIS}
          />
          <YAxis tickFormatter={fmtAxis} width={58} axisLine={false} ticks={yTicks} domain={[yTicks[0], yTicks[yTicks.length - 1]]} {...AXIS} />
          <Tooltip
            content={<TT series={series} labelFmt={(t) => fmtDate(new Date(t).toISOString().slice(0, 10))} />}
            cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }}
          />
          {markers.map((m) => {
            const t = new Date(m.date + 'T12:00:00').getTime();
            if (!data.length || t < data[0].t || t > last.t) return null;
            return (
              <ReferenceLine
                key={m.date}
                x={t}
                stroke="var(--text-secondary)"
                strokeDasharray="6 4"
                strokeWidth={1.5}
                label={{ value: m.label, position: 'insideTopLeft', fill: 'var(--text-secondary)', fontSize: 11 }}
              />
            );
          })}
          {series.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: 'var(--surface-1)', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Havi változás: pozitív/negatív oszlopok egy alapvonalról (divergáló: kék / piros) */
export function ChangeBars({ rows, height = 220 }: { rows: { label: string; value: number }[]; height?: number }) {
  if (!rows.length) return <div className="empty">Legalább két pillanatkép kell</div>;
  const yTicks = niceTicks(...extent(rows, ['value']));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 10, right: 8, bottom: 0, left: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={16} {...AXIS} />
        <YAxis tickFormatter={fmtAxis} width={58} axisLine={false} ticks={yTicks} domain={[yTicks[0], yTicks[yTicks.length - 1]]} {...AXIS} />
        <ReferenceLine y={0} stroke="var(--axis)" />
        <Tooltip
          cursor={{ fill: 'var(--surface-2)' }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="tt">
                <div className="tt-title">{label}</div>
                <div className="tt-row">
                  Változás <b>{fmtSigned(payload[0].value as number)}</b>
                </div>
              </div>
            ) : null
          }
        />
        <Bar dataKey="value" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {rows.map((r, i) => (
            <Cell key={i} fill={r.value >= 0 ? 'var(--pos)' : 'var(--neg)'} radius={(r.value >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4]) as any} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Csoportosított oszlopok havi adatokra (pl. árbevétel vs. nyereség) */
export function MonthlyBars({ rows, series, height = 260 }: {
  rows: ({ month: string } & Record<string, number | string>)[];
  series: LineSeries[];
  height?: number;
}) {
  if (!rows.length) return <div className="empty">Nincs adat</div>;
  const yTicks = niceTicks(...extent(rows, series.map((x) => x.key)));
  return (
    <div>
      {series.length > 1 && (
        <div className="legend" style={{ marginBottom: 8 }}>
          {series.map((s) => (
            <span key={s.key} className="key">
              <span className="swatch" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} margin={{ top: 10, right: 8, bottom: 0, left: 4 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="month" tickFormatter={(m) => fmtMonth(m)} interval="preserveStartEnd" minTickGap={20} {...AXIS} />
          <YAxis tickFormatter={fmtAxis} width={58} axisLine={false} ticks={yTicks} domain={[yTicks[0], yTicks[yTicks.length - 1]]} {...AXIS} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)' }}
            content={<TT series={series} labelFmt={(m) => fmtMonth(m, true)} />}
          />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} fill={s.color} maxBarSize={18} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Egyszerű vonal (pl. hiteltartozás alakulása) – egy sorozat, jelölővel */
export function SimpleLine({ rows, color, label, todayX, height = 220 }: {
  rows: { x: string; y: number }[];
  color: string;
  label: string;
  todayX?: string;
  height?: number;
}) {
  const series = [{ key: 'y', label, color }];
  const yTicks = niceTicks(...extent(rows, ['y']));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 10, right: 16, bottom: 0, left: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="x" tickFormatter={(m) => m.slice(0, 4)} minTickGap={30} {...AXIS} />
        <YAxis tickFormatter={fmtAxis} width={58} axisLine={false} ticks={yTicks} domain={[yTicks[0], yTicks[yTicks.length - 1]]} {...AXIS} />
        <Tooltip content={<TT series={series} labelFmt={(m) => fmtMonth(m, true)} />} cursor={{ stroke: 'var(--axis)' }} />
        {todayX && (
          <ReferenceLine x={todayX} stroke="var(--text-secondary)" strokeDasharray="6 4" strokeWidth={1.5}
            label={{ value: 'Ma', position: 'insideTopRight', fill: 'var(--text-secondary)', fontSize: 11 }} />
        )}
        <Line dataKey="y" stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--surface-1)', strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
