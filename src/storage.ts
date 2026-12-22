import type { PortfolioData, Prices } from './types';

export interface Store {
  kind: 'local' | 'github';
  label: string;
  load(): Promise<{ data: PortfolioData | null; prices: Prices | null }>;
  save(data: PortfolioData): Promise<void>;
  refresh(onStatus: (msg: string) => void): Promise<Prices>;
}

export interface GitHubConn {
  kind: 'github';
  token: string;
  repo: string; // owner/name
  branch?: string;
}
export type Conn = GitHubConn | { kind: 'local' };

const CONN_KEY = 'portfolio.conn';

export function loadConn(): Conn | null {
  try {
    const raw = localStorage.getItem(CONN_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return import.meta.env.DEV ? { kind: 'local' } : null;
}
export function saveConn(c: Conn | null) {
  if (c) localStorage.setItem(CONN_KEY, JSON.stringify(c));
  else localStorage.removeItem(CONN_KEY);
}

export function makeStore(c: Conn): Store {
  return c.kind === 'local' ? new LocalStore() : new GitHubStore(c);
}

// ───────── Helyi (Vite dev szerver) ─────────
class LocalStore implements Store {
  kind = 'local' as const;
  label = 'Helyi mappa (data/)';
  async load() {
    const r = await fetch('/local-api/data', { cache: 'no-store' });
    if (!r.ok) throw new Error('A helyi adat nem olvasható');
    return r.json();
  }
  async save(data: PortfolioData) {
    const r = await fetch('/local-api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error('Mentés sikertelen');
  }
  async refresh(onStatus: (m: string) => void) {
    onStatus('Árfolyamok lekérése a Yahoo Finance-ról…');
    const r = await fetch('/local-api/refresh', { method: 'POST' });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? 'Frissítés sikertelen');
    return j as Prices;
  }
}

// ───────── GitHub (privát adat-repó) ─────────
const WORKFLOW = 'update-prices.yml';

function b64encode(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decode(s: string) {
  const bin = atob(s.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GitHubStore implements Store {
  kind = 'github' as const;
  label: string;
  private dataSha: string | null = null;
  constructor(private c: GitHubConn) {
    this.label = `GitHub: ${c.repo}`;
  }
  private get branch() {
    return this.c.branch || 'main';
  }
  private async api(path: string, init: RequestInit = {}) {
    const r = await fetch(`https://api.github.com/repos/${this.c.repo}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${this.c.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    return r;
  }
  private async getFile(name: string): Promise<{ text: string; sha: string } | null> {
    const r = await this.api(`/contents/${name}?ref=${this.branch}&t=${Date.now()}`);
    if (r.status === 404) return null;
    if (r.status === 401) throw new Error('Érvénytelen vagy lejárt GitHub token');
    if (!r.ok) throw new Error(`GitHub hiba (${r.status}) a(z) ${name} olvasásakor`);
    const j = await r.json();
    return { text: b64decode(j.content), sha: j.sha };
  }
  async load() {
    const [d, p] = await Promise.all([this.getFile('data.json'), this.getFile('prices.json')]);
    this.dataSha = d?.sha ?? null;
    return {
      data: d ? (JSON.parse(d.text) as PortfolioData) : null,
      prices: p ? (JSON.parse(p.text) as Prices) : null,
    };
  }
  async save(data: PortfolioData) {
    const body = {
      message: `Adat frissítése ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
      content: b64encode(JSON.stringify(data, null, 2) + '\n'),
      branch: this.branch,
      ...(this.dataSha ? { sha: this.dataSha } : {}),
    };
    const r = await this.api('/contents/data.json', { method: 'PUT', body: JSON.stringify(body) });
    if (r.status === 409 || r.status === 422)
      throw new Error('Az adat közben máshol (másik eszközön) módosult. Töltsd újra az oldalt, és ismételd meg.');
    if (!r.ok) throw new Error(`Mentés sikertelen (GitHub ${r.status})`);
    const j = await r.json();
    this.dataSha = j.content.sha;
  }
  async refresh(onStatus: (m: string) => void) {
    const started = Date.now();
    onStatus('Árfolyam-frissítés indítása (GitHub Actions)…');
    const r = await this.api(`/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      body: JSON.stringify({ ref: this.branch }),
    });
    if (r.status === 403 || r.status === 404)
      throw new Error('A tokennek nincs "Actions: írás" joga, vagy hiányzik a workflow a repóból.');
    if (!r.ok) throw new Error(`Nem sikerült elindítani (GitHub ${r.status})`);

    for (let i = 0; i < 60; i++) {
      await sleep(i < 3 ? 4000 : 3000);
      const rr = await this.api(`/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=1`);
      const run = (await rr.json()).workflow_runs?.[0];
      if (!run || new Date(run.created_at).getTime() < started - 15000) {
        onStatus('Várakozás a folyamat indulására…');
        continue;
      }
      if (run.status !== 'completed') {
        onStatus(`Árfolyamok lekérése… (${Math.round((Date.now() - started) / 1000)} mp)`);
        continue;
      }
      if (run.conclusion !== 'success') throw new Error('Az árfolyam-frissítés hibával állt le (lásd GitHub → Actions).');
      const p = await this.getFile('prices.json');
      if (!p) throw new Error('prices.json nem található');
      return JSON.parse(p.text) as Prices;
    }
    throw new Error('Időtúllépés – a frissítés túl sokáig tartott.');
  }
}

/** Kapcsolat ellenőrzése a beállításoknál */
export async function testGitHub(c: GitHubConn): Promise<string> {
  const r = await fetch(`https://api.github.com/repos/${c.repo}`, {
    headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' },
  });
  if (r.status === 401) throw new Error('Érvénytelen token');
  if (r.status === 404) throw new Error('A repó nem található (vagy a token nem fér hozzá)');
  if (!r.ok) throw new Error(`GitHub hiba: ${r.status}`);
  const j = await r.json();
  if (!j.private) throw new Error('FIGYELEM: a repó NYILVÁNOS! Az adataidat csak privát repóban tárold.');
  return `Kapcsolódva: ${j.full_name} (privát)`;
}
