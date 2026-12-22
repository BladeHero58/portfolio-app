import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PortfolioData, Prices, Snapshot } from './types';
import { buildSnapshot, computeSummary, type Summary } from './calc';
import { loadConn, makeStore, saveConn, type Conn, type Store } from './storage';

interface Ctx {
  conn: Conn | null;
  setConn: (c: Conn | null) => void;
  store: Store | null;
  data: PortfolioData | null;
  prices: Prices | null;
  summary: Summary | null;
  loading: boolean;
  error: string | null;
  busy: string | null;
  saving: boolean;
  /** módosítás + automatikus mentés */
  update: (fn: (d: PortfolioData) => PortfolioData) => Promise<void>;
  refreshPrices: () => Promise<Prices | null>;
  createReport: (note?: string) => Promise<Snapshot | null>;
  reload: () => Promise<void>;
  toast: (msg: string, kind?: 'ok' | 'err') => void;
  toasts: { id: number; msg: string; kind: 'ok' | 'err' }[];
}

const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [conn, setConnState] = useState<Conn | null>(() => loadConn());
  const store = useMemo(() => (conn ? makeStore(conn) : null), [conn]);
  const [data, setData] = useState<PortfolioData | null>(null);
  const [prices, setPrices] = useState<Prices | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toasts, setToasts] = useState<Ctx['toasts']>([]);
  const dataRef = useRef<PortfolioData | null>(null);
  dataRef.current = data;
  const saveChain = useRef(Promise.resolve());

  const toast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'err' ? 7000 : 3500);
  }, []);

  const setConn = (c: Conn | null) => {
    saveConn(c);
    setData(null);
    setPrices(null);
    setConnState(c);
  };

  const reload = useCallback(async () => {
    if (!store) return;
    setLoading(true);
    setError(null);
    try {
      const r = await store.load();
      setData(r.data);
      setPrices(r.prices);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    reload();
  }, [reload]);

  const summary = useMemo(() => (data ? computeSummary(data, prices) : null), [data, prices]);

  const update = useCallback(
    async (fn: (d: PortfolioData) => PortfolioData) => {
      if (!dataRef.current || !store) return;
      const next = { ...fn(structuredClone(dataRef.current)), updatedAt: new Date().toISOString() };
      dataRef.current = next;
      setData(next);
      setSaving(true);
      // mentések sorba fűzve, hogy a GitHub sha ne ütközzön
      saveChain.current = saveChain.current
        .then(() => store.save(next))
        .catch((e) => toast((e as Error).message, 'err'))
        .finally(() => setSaving(false));
      await saveChain.current;
    },
    [store, toast],
  );

  const refreshPrices = useCallback(async () => {
    if (!store) return null;
    setBusy('Árfolyamok frissítése…');
    try {
      const p = await store.refresh((m) => setBusy(m));
      setPrices(p);
      const errs = p.errors?.filter((e) => !e.startsWith('WBA')) ?? [];
      toast(errs.length ? `Frissítve, de ${errs.length} árfolyam nem jött le: ${errs.join(', ')}` : 'Árfolyamok frissítve', errs.length ? 'err' : 'ok');
      return p;
    } catch (e) {
      toast((e as Error).message, 'err');
      return null;
    } finally {
      setBusy(null);
    }
  }, [store, toast]);

  const createReport = useCallback(
    async (note?: string) => {
      const p = await refreshPrices();
      const d = dataRef.current;
      if (!d) return null;
      const sum = computeSummary(d, p ?? prices);
      const snap = buildSnapshot(d, sum, note);
      if (!p) toast('A kimutatás a legutóbb mentett árfolyamokkal készült.', 'err');
      await update((x) => {
        x.snapshots = [...x.snapshots.filter((s) => !(s.date === snap.date && s.source === 'app')), snap].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        return x;
      });
      toast('Kimutatás elmentve');
      return snap;
    },
    [refreshPrices, prices, update, toast],
  );

  return (
    <AppCtx.Provider
      value={{ conn, setConn, store, data, prices, summary, loading, error, busy, saving, update, refreshPrices, createReport, reload, toast, toasts }}
    >
      {children}
    </AppCtx.Provider>
  );
}
