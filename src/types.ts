export type Ccy = 'HUF' | 'EUR' | 'USD';
export type AssetClass = 'etf' | 'stock' | 'crypto' | 'bond' | 'cash';

export interface Platform {
  id: string;
  name: string;
  /** Eddig befizetett összeg HUF-ban (amit te tettél be, nem a hozam) */
  investedHUF?: number | null;
  note?: string;
}

export interface Account {
  id: string;
  platformId: string;
  name: string;
  tbszYear?: number;
  note?: string;
}

export interface Asset {
  id: string;
  name: string;
  class: AssetClass;
  currency: Ccy;
  yahoo?: string;
  isin?: string;
  /** Kézi ár, ha nincs Yahoo-szimbólum */
  manualPrice?: number | null;
}

export interface Txn {
  id: string;
  /** YYYY-MM-DD, vagy '' ha ismeretlen */
  date: string;
  accountId: string;
  assetId: string;
  type: 'buy' | 'sell';
  /** null = darabszám ismeretlen (Excel import) */
  qty: number | null;
  /** egységár az eszköz devizájában */
  price: number | null;
  /** teljes összeg, ha a darabszám ismeretlen */
  amount?: number;
  fee?: number;
  note?: string;
}

export interface CashBalance {
  id: string;
  accountId: string;
  currency: Ccy;
  amount: number;
  note?: string;
}

export interface Bond {
  id: string;
  accountId: string;
  name: string;
  currency: Ccy;
  principal: number;
  /** éves kamat %-ban (tájékoztató) */
  rate?: number | null;
  maturity?: string | null;
  /** ha megadod, ezt használja érték helyett (pl. Kincstár által mutatott érték) */
  marketValue?: number | null;
  note?: string;
}

export interface Valuation {
  date: string;
  value: number;
  note?: string;
}

export interface Loan {
  bank: string;
  principal: number;
  /** éves kamat % */
  rate: number;
  termMonths: number;
  monthlyPayment: number;
  /** YYYY-MM – első törlesztés hónapja */
  firstPayment: string;
  /** banktól kapott tényleges tartozás-adatok; a számítás a legutolsótól indul */
  balanceChecks: { date: string; balance: number }[];
}

export interface DatedAmount {
  id: string;
  date: string;
  amount: number;
  category?: string;
  note?: string;
}

export interface Property {
  name: string;
  purchaseDate: string;
  purchasePrice: number;
  downPayment: number;
  monthlyRent: number;
  valuations: Valuation[];
  loan: Loan;
  rents: DatedAmount[];
  costs: DatedAmount[];
}

export interface Snapshot {
  id: string;
  date: string;
  source: 'excel' | 'app';
  /** befektetések (lakás nélkül) HUF-ban */
  liquidHUF: number;
  byCcy?: Partial<Record<Ccy, number | null>>;
  byClass?: Partial<Record<AssetClass, number>>;
  byPlatform?: Record<string, number>;
  propertyValueHUF?: number;
  loanBalanceHUF?: number;
  netWorthHUF?: number;
  investedHUF?: number;
  fx?: { EURHUF: number; USDHUF: number };
  positions?: { label: string; account: string; valueHUF: number; pnlHUF: number | null }[];
  note?: string;
}

export interface BusinessMonth {
  month: string;
  revenue: number;
  tax: number;
  profit: number;
}

export interface SpendingMonth {
  month: string;
  cost: number;
  cash: number;
  invested: number;
  businessTax: number;
}

export interface WatchItem {
  id: string;
  symbol: string;
  profile?: string;
  divYears?: string;
  startDiv?: string;
  debt?: string;
  shares?: string;
  earnings?: string;
  coverage?: string;
  maxWeight?: string;
  note?: string;
  targetPrice?: number | null;
}

export interface PortfolioData {
  version: 1;
  updatedAt: string;
  platforms: Platform[];
  accounts: Account[];
  assets: Asset[];
  transactions: Txn[];
  cash: CashBalance[];
  bonds: Bond[];
  property: Property;
  snapshots: Snapshot[];
  business: BusinessMonth[];
  spending: SpendingMonth[];
  watchlist: WatchItem[];
  notes?: string[];
}

export interface Quote {
  price: number;
  currency: string;
  prevClose: number | null;
  name: string;
  time: string | null;
}

export interface Prices {
  updatedAt: string;
  fx: { EURHUF: number | null; USDHUF: number | null };
  quotes: Record<string, Quote>;
  errors?: string[];
}
