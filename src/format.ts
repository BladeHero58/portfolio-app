const nf0 = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });
const nf4 = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 4 });

export const fmtInt = (v: number | null | undefined) => (v == null || isNaN(v) ? '–' : nf0.format(v));
export const fmtNum = (v: number | null | undefined, digits = 2) =>
  v == null || isNaN(v) ? '–' : (digits > 2 ? nf4 : nf2).format(v);

export const fmtHUF = (v: number | null | undefined) => (v == null || isNaN(v) ? '–' : `${nf0.format(v)} Ft`);

export function fmtCcy(v: number | null | undefined, ccy: string) {
  if (v == null || isNaN(v)) return '–';
  if (ccy === 'HUF') return fmtHUF(v);
  const sym = ccy === 'EUR' ? '€' : ccy === 'USD' ? '$' : ccy + ' ';
  return `${sym}${nf2.format(v)}`;
}

/** 9 078 830 -> "9,08 M Ft"; 845 000 -> "845 E Ft" */
export function fmtCompact(v: number | null | undefined, unit = ' Ft') {
  if (v == null || isNaN(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e9) return `${nf2.format(v / 1e9)} Mrd${unit}`;
  if (a >= 1e6) return `${nf2.format(v / 1e6)} M${unit}`;
  if (a >= 1e4) return `${nf0.format(v / 1e3)} E${unit}`;
  return `${nf0.format(v)}${unit}`;
}

/** tengelyfelirat: 0 / 5 M / 10 M */
export function fmtAxis(v: number) {
  const a = Math.abs(v);
  if (a >= 1e6) return `${nf2.format(v / 1e6)} M`;
  if (a >= 1e3) return `${nf0.format(v / 1e3)} E`;
  return nf0.format(v);
}

export const fmtSigned = (v: number | null | undefined, f: (x: number) => string = fmtHUF) =>
  v == null || isNaN(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v))}`;

export const fmtPct = (v: number | null | undefined, signed = true) =>
  v == null || isNaN(v) ? '–' : `${signed && v > 0 ? '+' : v < 0 ? '−' : ''}${nf2.format(Math.abs(v))}%`;

const months = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
const monthsLong = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return 'ismeretlen';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!d) return `${y}. ${months[m - 1]}`;
  return `${y}. ${months[m - 1]} ${d}.`;
}
export function fmtMonth(ym: string, long = false) {
  const [y, m] = ym.split('-').map(Number);
  return `${y}. ${(long ? monthsLong : months)[m - 1]}`;
}
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '–';
  const d = new Date(iso);
  return `${fmtDate(d.toISOString().slice(0, 10))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const uid = () => Math.random().toString(36).slice(2, 12);
