import type { AssetClass, Ccy, PortfolioData, Prices, Property, Snapshot, Txn } from './types';

export type Fx = { EURHUF: number; USDHUF: number };

export const CLASS_LABEL: Record<AssetClass, string> = {
  etf: 'ETF',
  stock: 'Részvény',
  crypto: 'Kripto',
  bond: 'Állampapír',
  cash: 'Készpénz',
};
export const CLASS_ORDER: AssetClass[] = ['etf', 'stock', 'bond', 'crypto', 'cash'];

export function toHUF(amount: number, ccy: string, fx: Fx): number {
  if (ccy === 'HUF') return amount;
  if (ccy === 'EUR') return amount * fx.EURHUF;
  if (ccy === 'USD') return amount * fx.USDHUF;
  return NaN;
}

/** devizából devizába (pl. ha a Yahoo-ár más devizában jön) */
function convert(amount: number, from: string, to: Ccy, fx: Fx): number {
  if (from === to) return amount;
  const huf = toHUF(amount, from, fx);
  return to === 'HUF' ? huf : huf / (to === 'EUR' ? fx.EURHUF : fx.USDHUF);
}

export function txnSort(a: Txn, b: Txn) {
  return (a.date || '0000').localeCompare(b.date || '0000');
}

export interface Position {
  key: string;
  accountId: string;
  assetId: string;
  assetName: string;
  accountName: string;
  platformId: string;
  platformName: string;
  cls: AssetClass;
  currency: Ccy;
  /** null = ismeretlen darabszám */
  qty: number | null;
  avgCost: number | null;
  costBasis: number; // eszköz devizájában
  price: number | null;
  value: number; // eszköz devizájában (ha ár/darab hiányzik: beszerzési érték)
  valueHUF: number;
  costHUF: number;
  pnl: number | null;
  pnlHUF: number | null;
  pnlPct: number | null;
  dayChangeHUF: number | null;
  realized: number;
  estimated: boolean; // érték becsült (hiányzó darab/ár)
  closed: boolean;
  txns: Txn[];
}

export interface Summary {
  fx: Fx;
  positions: Position[];
  closedPositions: Position[];
  bondsHUF: number;
  cashHUF: number;
  liquidHUF: number;
  investedHUF: number;
  dayChangeHUF: number;
  byClass: Record<AssetClass, number>;
  byPlatform: Record<string, number>;
  byCcy: Record<Ccy, number>;
  property: PropertyStatus;
  netWorthHUF: number;
  estimatedCount: number;
}

export interface PropertyStatus {
  value: number;
  valueDate: string | null;
  loanBalance: number;
  equity: number;
  paymentsMade: number;
  rentTotal: number;
  costTotal: number;
  grossYieldPct: number;
}

export function getFx(prices: Prices | null): Fx | null {
  if (!prices?.fx.EURHUF || !prices.fx.USDHUF) return null;
  return { EURHUF: prices.fx.EURHUF, USDHUF: prices.fx.USDHUF };
}

export function computeSummary(data: PortfolioData, prices: Prices | null, fxFallback?: Fx): Summary {
  const fx = getFx(prices) ?? fxFallback ?? { EURHUF: 400, USDHUF: 360 };
  const accById = new Map(data.accounts.map((a) => [a.id, a]));
  const platById = new Map(data.platforms.map((p) => [p.id, p]));
  const assetById = new Map(data.assets.map((a) => [a.id, a]));

  const groups = new Map<string, Txn[]>();
  for (const t of data.transactions) {
    const k = `${t.accountId}|${t.assetId}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }

  const positions: Position[] = [];
  const closedPositions: Position[] = [];
  for (const [key, txns] of groups) {
    txns.sort(txnSort);
    const { accountId, assetId } = txns[0];
    const asset = assetById.get(assetId);
    const acc = accById.get(accountId);
    if (!asset || !acc) continue;
    const plat = platById.get(acc.platformId);

    let qty: number | null = 0;
    let cost = 0;
    let realized = 0;
    for (const t of txns) {
      const fee = t.fee ?? 0;
      if (t.type === 'buy') {
        if (t.qty == null || t.price == null) {
          qty = null;
          cost += (t.amount ?? 0) + fee;
        } else {
          if (qty != null) qty += t.qty;
          cost += t.qty * t.price + fee;
        }
      } else {
        const sQty = t.qty ?? 0;
        const sPrice = t.price ?? 0;
        if (qty != null && qty > 0) {
          const avg = cost / qty;
          const q = Math.min(sQty, qty);
          realized += (sPrice - avg) * q - fee;
          cost -= avg * q;
          qty -= q;
          if (qty < 1e-9) {
            qty = 0;
            cost = 0;
          }
        }
      }
    }

    const quote = asset.yahoo ? prices?.quotes[asset.yahoo] : undefined;
    let price: number | null = null;
    if (quote) price = convert(quote.price, quote.currency, asset.currency, fx);
    else if (asset.manualPrice != null) price = asset.manualPrice;

    const estimated = qty == null || price == null;
    const value = qty != null && price != null ? qty * price : cost;
    const pnl = estimated ? null : value - cost;
    let dayChangeHUF: number | null = null;
    if (quote?.prevClose && qty != null) {
      const prev = convert(quote.prevClose, quote.currency, asset.currency, fx);
      dayChangeHUF = toHUF((price! - prev) * qty, asset.currency, fx);
    }

    const pos: Position = {
      key,
      accountId,
      assetId,
      assetName: asset.name,
      accountName: acc.name,
      platformId: acc.platformId,
      platformName: plat?.name ?? acc.platformId,
      cls: asset.class,
      currency: asset.currency,
      qty,
      avgCost: qty ? cost / qty : null,
      costBasis: cost,
      price,
      value,
      valueHUF: toHUF(value, asset.currency, fx),
      costHUF: toHUF(cost, asset.currency, fx),
      pnl,
      pnlHUF: pnl == null ? null : toHUF(pnl, asset.currency, fx),
      pnlPct: pnl == null || cost === 0 ? null : (pnl / cost) * 100,
      dayChangeHUF,
      realized,
      estimated,
      closed: qty === 0,
      txns,
    };
    (pos.closed ? closedPositions : positions).push(pos);
  }
  positions.sort((a, b) => b.valueHUF - a.valueHUF);

  const byClass: Record<AssetClass, number> = { etf: 0, stock: 0, crypto: 0, bond: 0, cash: 0 };
  const byPlatform: Record<string, number> = {};
  const byCcy: Record<Ccy, number> = { HUF: 0, EUR: 0, USD: 0 };
  const addPlat = (accountId: string, v: number) => {
    const pid = accById.get(accountId)?.platformId ?? '?';
    byPlatform[pid] = (byPlatform[pid] ?? 0) + v;
  };

  let dayChangeHUF = 0;
  for (const p of positions) {
    byClass[p.cls] += p.valueHUF;
    byCcy[p.currency] += p.valueHUF;
    addPlat(p.accountId, p.valueHUF);
    dayChangeHUF += p.dayChangeHUF ?? 0;
  }
  let bondsHUF = 0;
  for (const b of data.bonds) {
    const v = toHUF(b.marketValue ?? b.principal, b.currency, fx);
    bondsHUF += v;
    byCcy[b.currency] += v;
    addPlat(b.accountId, v);
  }
  byClass.bond += bondsHUF;
  let cashHUF = 0;
  for (const c of data.cash) {
    const v = toHUF(c.amount, c.currency, fx);
    cashHUF += v;
    byCcy[c.currency] += v;
    addPlat(c.accountId, v);
  }
  byClass.cash += cashHUF;

  const liquidHUF = Object.values(byClass).reduce((s, v) => s + v, 0);
  const investedHUF = data.platforms.reduce((s, p) => s + (p.investedHUF ?? 0), 0);
  const property = propertyStatus(data.property, new Date());

  return {
    fx,
    positions,
    closedPositions,
    bondsHUF,
    cashHUF,
    liquidHUF,
    investedHUF,
    dayChangeHUF,
    byClass,
    byPlatform,
    byCcy,
    property,
    netWorthHUF: liquidHUF + property.equity,
    estimatedCount: positions.filter((p) => p.estimated).length,
  };
}

// ───────── Ingatlan / hitel ─────────

const monthIdx = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + (m - 1);
};

export function loanBalanceAt(p: Property, date: Date): { balance: number; paymentsMade: number } {
  const loan = p.loan;
  const nowIdx = date.getFullYear() * 12 + date.getMonth();
  const firstIdx = monthIdx(loan.firstPayment);
  const r = loan.rate / 100 / 12;

  // kiindulás: legutolsó banki adat a dátum előtt, különben a folyósított összeg
  const checks = [...(loan.balanceChecks ?? [])]
    .filter((c) => monthIdx(c.date.slice(0, 7)) <= nowIdx)
    .sort((a, b) => a.date.localeCompare(b.date));
  let balance = loan.principal;
  let startIdx = firstIdx;
  const last = checks[checks.length - 1];
  if (last) {
    balance = last.balance;
    startIdx = Math.max(firstIdx, monthIdx(last.date.slice(0, 7)) + 1);
  }
  for (let m = startIdx; m <= nowIdx && balance > 0; m++) {
    balance = balance * (1 + r) - loan.monthlyPayment;
  }
  const paymentsMade = Math.max(0, Math.min(loan.termMonths, nowIdx - firstIdx + 1));
  return { balance: Math.max(0, balance), paymentsMade };
}

export function propertyValueAt(p: Property, date: Date): { value: number; date: string | null } {
  const iso = date.toISOString().slice(0, 10);
  const vals = [...p.valuations].filter((v) => v.date <= iso).sort((a, b) => a.date.localeCompare(b.date));
  const v = vals[vals.length - 1];
  return v ? { value: v.value, date: v.date } : { value: p.purchasePrice, date: null };
}

export function propertyStatus(p: Property, date: Date): PropertyStatus {
  const { value, date: valueDate } = propertyValueAt(p, date);
  const { balance, paymentsMade } = loanBalanceAt(p, date);
  return {
    value,
    valueDate,
    loanBalance: balance,
    equity: value - balance,
    paymentsMade,
    rentTotal: p.rents.reduce((s, r) => s + r.amount, 0),
    costTotal: p.costs.reduce((s, r) => s + r.amount, 0),
    grossYieldPct: value ? ((p.monthlyRent * 12) / value) * 100 : 0,
  };
}

/** Pillanatkép nettó vagyona: ha nincs eltárolva, a lakás becsült tőkéjével számolva */
export function snapshotNetWorth(s: Snapshot, p: Property): number {
  if (s.netWorthHUF != null) return s.netWorthHUF;
  const d = new Date(s.date + 'T12:00:00');
  if (s.date < p.purchaseDate) return s.liquidHUF;
  return s.liquidHUF + propertyStatus(p, d).equity;
}

export function buildSnapshot(data: PortfolioData, sum: Summary, note?: string): Snapshot {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const platName = new Map(data.platforms.map((p) => [p.id, p.name]));
  return {
    id: Math.random().toString(36).slice(2, 12),
    date: iso,
    source: 'app',
    liquidHUF: Math.round(sum.liquidHUF),
    byCcy: Object.fromEntries(Object.entries(sum.byCcy).map(([k, v]) => [k, Math.round(v)])),
    byClass: Object.fromEntries(Object.entries(sum.byClass).map(([k, v]) => [k, Math.round(v)])),
    byPlatform: Object.fromEntries(Object.entries(sum.byPlatform).map(([k, v]) => [platName.get(k) ?? k, Math.round(v)])),
    propertyValueHUF: Math.round(sum.property.value),
    loanBalanceHUF: Math.round(sum.property.loanBalance),
    netWorthHUF: Math.round(sum.netWorthHUF),
    investedHUF: Math.round(sum.investedHUF),
    fx: sum.fx,
    positions: [
      ...sum.positions.map((p) => ({
        label: p.assetId,
        account: p.accountName,
        valueHUF: Math.round(p.valueHUF),
        pnlHUF: p.pnlHUF == null ? null : Math.round(p.pnlHUF),
      })),
      ...data.bonds.map((b) => ({
        label: b.name,
        account: 'Állampapír',
        valueHUF: Math.round(toHUF(b.marketValue ?? b.principal, b.currency, sum.fx)),
        pnlHUF: null,
      })),
    ],
    note,
  };
}

/** TBSZ: gyűjtőév + 3 év után 10% adó, + 5 év után adómentes (a lekötési év végén) */
export function tbszDates(year: number) {
  return { partial: `${year + 3}-12-31`, taxFree: `${year + 5}-12-31` };
}
