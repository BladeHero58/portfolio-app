import { useEffect, useState } from 'react';
import { useApp } from './state';
import { Busy } from './components/ui';
import { fmtDateTime } from './format';
import Dashboard from './pages/Dashboard';
import Holdings from './pages/Holdings';
import Transactions from './pages/Transactions';
import Bonds from './pages/Bonds';
import PropertyPage from './pages/Property';
import Reports, { ReportView } from './pages/Reports';
import Business from './pages/Business';
import Spending from './pages/Spending';
import Watchlist from './pages/Watchlist';
import Settings from './pages/Settings';
import Login from './pages/Login';

const NAV: [string, string, string][] = [
  ['', '◉', 'Áttekintés'],
  ['befektetesek', '▤', 'Befektetések'],
  ['tranzakciok', '⇄', 'Tranzakciók'],
  ['allampapirok', '◈', 'Állampapírok'],
  ['ingatlan', '⌂', 'Ingatlan'],
  ['kimutatasok', '▦', 'Kimutatások'],
  ['-', '', ''],
  ['vallalkozas', '◧', 'Vállalkozás'],
  ['koltes', '◫', 'Havi költés'],
  ['figyelolista', '☆', 'Figyelőlista'],
  ['-', '', ''],
  ['beallitasok', '⚙', 'Beállítások'],
];

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const h = () => {
      setRoute(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  return route;
}

export function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const s = localStorage.getItem('portfolio.theme');
    if (s === 'light' || s === 'dark') return s;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('portfolio.theme', theme);
  }, [theme]);
  return [theme, setTheme] as const;
}

export default function App() {
  const { conn, data, loading, error, busy, saving, prices, toasts, refreshPrices, reload } = useApp();
  const route = useHashRoute();
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useTheme();

  useEffect(() => setMenu(false), [route]);

  if (!conn) return <Login />;

  const [page, param] = route.split('/');
  let content;
  if (loading && !data) content = <div className="empty"><Busy text="Adatok betöltése…" /></div>;
  else if (error)
    content = (
      <div className="card">
        <h2 className="bad">Hiba az adatok betöltésekor</h2>
        <p>{error}</p>
        <div className="row">
          <button onClick={reload}>Újra</button>
          <a href="#/beallitasok">Kapcsolat beállítása</a>
        </div>
      </div>
    );
  else if (!data && page !== 'beallitasok')
    content = (
      <div className="card">
        <h2>Még nincs adat</h2>
        <p className="muted">A kiválasztott tárhelyen nincs data.json. A Beállításokban importálhatsz egy biztonsági mentést.</p>
        <a href="#/beallitasok">Beállítások →</a>
      </div>
    );
  else
    content =
      page === 'befektetesek' ? <Holdings /> :
      page === 'tranzakciok' ? <Transactions /> :
      page === 'allampapirok' ? <Bonds /> :
      page === 'ingatlan' ? <PropertyPage /> :
      page === 'kimutatasok' ? (param ? <ReportView id={param} /> : <Reports />) :
      page === 'vallalkozas' ? <Business /> :
      page === 'koltes' ? <Spending /> :
      page === 'figyelolista' ? <Watchlist /> :
      page === 'beallitasok' ? <Settings /> :
      <Dashboard />;

  return (
    <div className="shell">
      <div className="mobile-bar">
        <button className="ghost" onClick={() => setMenu(true)} aria-label="Menü">☰</button>
        <b>Portfólió</b>
        <span className="spacer" />
        <button className="sm" onClick={refreshPrices} disabled={!!busy}>↻</button>
      </div>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="brand">
          <img src="./icon.svg" alt="" /> Portfólió
        </div>
        <nav className="nav">
          {NAV.map(([path, ico, label], i) =>
            path === '-' ? (
              <div className="nav-sep" key={i} />
            ) : (
              <a key={path} href={`#/${path}`} className={page === path ? 'active' : ''}>
                <span className="ico" aria-hidden>{ico}</span>
                {label}
              </a>
            ),
          )}
        </nav>
        <div className="sidebar-foot stack" style={{ gap: 8 }}>
          <div>Árfolyamok: {fmtDateTime(prices?.updatedAt)}</div>
          {saving && <Busy text="Mentés…" />}
          <button className="sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? '☀ Világos mód' : '☾ Sötét mód'}
          </button>
        </div>
      </aside>
      <main className="main">
        {busy && (
          <div className="note no-print" style={{ marginBottom: 16, background: 'var(--surface-2)', color: 'var(--text-primary)' }}>
            <Busy text={busy} />
          </div>
        )}
        {content}
      </main>
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'err' ? 'err' : ''}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
