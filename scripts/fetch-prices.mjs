// Árfolyamok lekérése a Yahoo Finance (nem hivatalos) chart végpontjáról.
// Használat:  node scripts/fetch-prices.mjs <data.json> <prices.json>
// Ugyanez a modul fut helyben (Vite dev szerver) és a GitHub Actionben.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const FX_SYMBOLS = { EURHUF: 'EURHUF=X', USDHUF: 'USDHUF=X' };

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

async function fetchQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${symbol}: HTTP ${res.status}`);
  const json = await res.json();
  const r = json?.chart?.result?.[0];
  if (!r?.meta?.regularMarketPrice) throw new Error(`${symbol}: nincs ár`);
  const closes = (r.indicators?.quote?.[0]?.close ?? []).filter((x) => typeof x === 'number');
  const price = r.meta.regularMarketPrice;
  // előző záróár: az utolsó előtti napi záró (ha a mai még nincs lezárva, az utolsó)
  let prevClose = null;
  if (closes.length >= 2) {
    const last = closes[closes.length - 1];
    prevClose = Math.abs(last - price) / price < 1e-6 ? closes[closes.length - 2] : last;
  }
  return {
    price,
    currency: r.meta.currency,
    prevClose,
    name: r.meta.longName || r.meta.shortName || symbol,
    time: r.meta.regularMarketTime ? new Date(r.meta.regularMarketTime * 1000).toISOString() : null,
  };
}

export function collectSymbols(data) {
  const set = new Set();
  for (const a of data.assets ?? []) if (a.yahoo) set.add(a.yahoo);
  for (const w of data.watchlist ?? []) if (w.symbol && /^[A-Z.\-]{1,10}$/.test(w.symbol.trim())) set.add(w.symbol.trim());
  for (const s of Object.values(FX_SYMBOLS)) set.add(s);
  return [...set];
}

export async function fetchPrices(data) {
  const symbols = collectSymbols(data);
  const quotes = {};
  const errors = [];
  const queue = [...symbols];
  const worker = async () => {
    while (queue.length) {
      const s = queue.shift();
      try {
        quotes[s] = await fetchQuote(s);
      } catch (e) {
        errors.push(String(e.message ?? e));
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  const fx = {
    EURHUF: quotes[FX_SYMBOLS.EURHUF]?.price ?? null,
    USDHUF: quotes[FX_SYMBOLS.USDHUF]?.price ?? null,
  };
  return { updatedAt: new Date().toISOString(), fx, quotes, errors };
}

// CLI
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [dataPath, outPath] = process.argv.slice(2);
  if (!dataPath || !outPath) {
    console.error('Használat: node fetch-prices.mjs <data.json> <prices.json>');
    process.exit(2);
  }
  const data = JSON.parse(await readFile(dataPath, 'utf8'));
  const prices = await fetchPrices(data);
  if (!prices.fx.EURHUF || !prices.fx.USDHUF) {
    console.error('Devizaárfolyam nem érhető el, a prices.json nem frissül.', prices.errors);
    process.exit(1);
  }
  await writeFile(outPath, JSON.stringify(prices, null, 2) + '\n', 'utf8');
  console.log(`OK: ${Object.keys(prices.quotes).length} árfolyam, ${prices.errors.length} hiba`);
  if (prices.errors.length) console.log(prices.errors.join('\n'));
}
