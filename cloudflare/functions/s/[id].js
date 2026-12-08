// GET /s/<id> -> 302 to the long address stored by /api/short. See ../../lib/short.js for the rules.
import { PATH_OK, ID_OK, run } from "../../lib/short.js";

const gone = () =>
  new Response("없는 공유 주소입니다. / This share link does not exist.", {
    status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
  });

export async function onRequestGet({ params, request, env }) {
  const id = String(params.id || "");
  if (!ID_OK.test(id)) return gone();
  const row = await run(env, () => env.DB.prepare(`SELECT path FROM short WHERE id = ?1`).bind(id).first());
  if (!row || !PATH_OK.test(row.path)) return gone();
  return new Response(null, {
    status: 302,
    headers: { location: new URL(row.path, request.url).href, "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" },
  });
}
