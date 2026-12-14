/* 도트 3D 뷰어의 일꾼(Web Worker): 장면의 겉면을 화면과 따로 만든다 → 처음 보는 동작이 나와도 화면은 60fps 로 돈다.
   {id, bytes} 영웅 자료 · {id, c, f} 장면 하나 → {id, key, o} 겉면(dot3d.js 의 faces 와 같은 꼴) */
importScripts('dot3d.js' + location.search);             // 화면과 같은 판(?v=)으로
const all = {};
onmessage = async ({ data: { id, bytes, c, f } }) => {
  if (bytes) { all[id] = DOT.open(bytes); return; }
  const key = c * 4096 + f;
  try { const h = await all[id], o = h.faces(c, f); h.seen.delete(key); postMessage({ id, key, o }, [o.a.buffer]); }
  catch { postMessage({ id, key }); }
};
