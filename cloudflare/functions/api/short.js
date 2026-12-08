// POST /api/short {path} -> {ok, id}. See ../../lib/short.js for the rules.
// Each sender (a salted hash of the IP, nothing else kept) may make 10 new links a minute and 100 a day;
// asking again for an address that already has a link costs nothing.
import { json, PATH_OK, ids, run } from "../../lib/short.js";

const LIMITS = { perMinute: 10, perDay: 100 };

async function sha256hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost({ request, env }) {
  let path;
  try {
    path = String((await request.json()).path || "");
  } catch {
    return json({ ok: false, error: "잘못된 요청" }, 400);
  }
  if (!PATH_OK.test(path)) return json({ ok: false, error: "이 사이트의 주소만 줄일 수 있어요" }, 400);

  const cand = await ids(path);
  const found = await run(env, () =>
    env.DB.prepare(`SELECT id, path FROM short WHERE id IN (?1, ?2, ?3, ?4)`).bind(...cand).all());
  const rows = found.results || [];
  const same = rows.find((r) => r.path === path);
  if (same) return json({ ok: true, id: same.id });
  const free = cand.find((id) => !rows.some((r) => r.id === id));
  if (!free) return json({ ok: false, error: "지금은 줄일 수 없어요" }, 500);

  const ip = request.headers.get("cf-connecting-ip") || "";
  const ipHash = (await sha256hex(`hotscrap-short:${ip}`)).slice(0, 32);
  const now = new Date();
  const ago = (ms) => new Date(now.getTime() - ms).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT SUM(created_at > ?2) AS minute, COUNT(*) AS day FROM short WHERE ip_hash = ?1 AND created_at > ?3`
  ).bind(ipHash, ago(60e3), ago(864e5)).all();
  const used = results[0] || {};
  if ((used.minute || 0) >= LIMITS.perMinute || (used.day || 0) >= LIMITS.perDay)
    return json({ ok: false, error: "잠시 뒤에 다시 해 주세요" }, 429);

  await env.DB.prepare(`INSERT OR IGNORE INTO short (id, path, created_at, ip_hash) VALUES (?1, ?2, ?3, ?4)`)
    .bind(free, path, now.toISOString(), ipHash).run();
  return json({ ok: true, id: free });
}
