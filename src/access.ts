// Jelszavas belépés: a GitHub token egy jelszóval titkosítva (PBKDF2-SHA256 + AES-256-GCM)
// a nyilvános app-repó access.json fájljában van. Jelszó nélkül a token nem olvasható ki.
import type { GitHubConn } from './storage';

const ITERATIONS = 600_000;
export const MIN_PASSWORD = 12;

export interface AccessFile {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  data: string;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iter: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptConn(c: GitHubConn, password: string): Promise<AccessFile> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const plain = new TextEncoder().encode(JSON.stringify({ token: c.token, repo: c.repo }));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return { v: 1, kdf: 'PBKDF2-SHA256', iter: ITERATIONS, salt: b64(salt), iv: b64(iv), data: b64(enc) };
}

export async function decryptConn(f: AccessFile, password: string): Promise<GitHubConn> {
  const key = await deriveKey(password, unb64(f.salt), f.iter);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.data));
    const { token, repo } = JSON.parse(new TextDecoder().decode(plain));
    return { kind: 'github', token, repo };
  } catch {
    throw new Error('Hibás jelszó.');
  }
}

/** Az app saját repója: <user>.github.io/<repo>/ címből, különben alapértelmezés */
export function appRepo(): string {
  const { hostname, pathname } = window.location;
  if (hostname.endsWith('.github.io')) {
    const owner = hostname.split('.')[0];
    const repo = pathname.split('/').filter(Boolean)[0];
    if (repo) return `${owner}/${repo}`;
  }
  return import.meta.env.VITE_APP_REPO || 'BladeHero58/portfolio-app';
}

/** A titkosított belépési fájl (nyilvános, token nélkül olvasható). null, ha még nincs beállítva. */
export async function fetchAccessFile(): Promise<AccessFile | null> {
  const r = await fetch(`https://api.github.com/repos/${appRepo()}/contents/access.json?t=${Date.now()}`, {
    headers: { Accept: 'application/vnd.github.raw+json' },
    cache: 'no-store',
  }).catch(() => null);
  if (r?.ok) return r.json();
  if (r && r.status !== 403 && r.status !== 429) return null; // 404: még nincs
  // API-korlát esetén a nyers fájl
  const raw = await fetch(`https://raw.githubusercontent.com/${appRepo()}/main/access.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
  return raw?.ok ? raw.json() : null;
}

/** A jelszavas belépés beállítása/cseréje – a token írási joga kell az app-repóhoz is */
export async function saveAccessFile(c: GitHubConn, password: string) {
  if (password.length < MIN_PASSWORD) throw new Error(`A jelszó legyen legalább ${MIN_PASSWORD} karakter.`);
  const file = await encryptConn(c, password);
  const url = `https://api.github.com/repos/${appRepo()}/contents/access.json`;
  const headers = { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const cur = await fetch(url, { headers, cache: 'no-store' });
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  const r = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: 'Jelszavas belépés frissítése',
      content: btoa(JSON.stringify(file, null, 2) + '\n'),
      ...(sha ? { sha } : {}),
    }),
  });
  if (r.status === 403 || r.status === 404)
    throw new Error(`A tokennek nincs írási joga a(z) ${appRepo()} repóhoz. A token beállításainál add hozzá ezt a repót is (Contents: Read and write).`);
  if (!r.ok) throw new Error(`Mentés sikertelen (GitHub ${r.status})`);
}

export async function removeAccessFile(c: GitHubConn) {
  const url = `https://api.github.com/repos/${appRepo()}/contents/access.json`;
  const headers = { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const cur = await fetch(url, { headers, cache: 'no-store' });
  if (!cur.ok) return;
  const { sha } = await cur.json();
  const r = await fetch(url, { method: 'DELETE', headers, body: JSON.stringify({ message: 'Jelszavas belépés kikapcsolása', sha }) });
  if (!r.ok) throw new Error(`Törlés sikertelen (GitHub ${r.status})`);
}
