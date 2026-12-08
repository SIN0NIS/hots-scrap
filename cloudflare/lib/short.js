// Short share links for hotscrap.com (Cloudflare Pages Functions, D1 binding DB). Shared by functions/api/short.js and functions/s/[id].js; kept outside functions/ so it is not a route itself.
//   POST /api/short  {path}  -> {ok, id}   stores one of this site's own long addresses ("/tier/?t=...")
//   GET  /s/<id>             -> 302 to that address
// The id is the start of the address's SHA-256 (base 62), so the same address always gets the same id and sharing
// twice stores nothing new. Only this site's own paths are accepted: a short link can never lead somewhere else.
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

// "/<app>/?<query>" with plain URL characters only: no "//host", no backslash, no control characters, no spaces.
export const PATH_OK = /^\/[a-z0-9_-]{1,24}\/\?[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]{1,6000}$/;
export const ID_OK = /^[0-9A-Za-z]{6,12}$/;

const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export async function ids(path) {
  const buf = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(path)));
  let n = 0n;
  for (const b of buf.slice(0, 12)) n = (n << 8n) | BigInt(b);
  let s = "";
  while (s.length < 12) { s += B62[Number(n % 62n)]; n /= 62n; }
  return [6, 8, 10, 12].map((len) => s.slice(0, len));   // longer ones only if a shorter one is taken by another address
}

const CREATE = `CREATE TABLE IF NOT EXISTS short (
  id TEXT PRIMARY KEY, path TEXT NOT NULL, created_at TEXT NOT NULL, ip_hash TEXT NOT NULL)`;

// Runs a statement; a fresh database has no table yet, so make it once and try again (no manual step on a rebuild).
export async function run(env, fn) {
  try {
    return await fn();
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) throw e;
    await env.DB.prepare(CREATE).run();
    return await fn();
  }
}
