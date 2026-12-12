/* ================= 그림 복사 =================
   지금 보는 지도(동선·영웅·판서 포함)와 오른쪽 세부 통계를 그림 한 장으로 — 클립보드에 복사하거나 PNG 로 저장한다.
   지도는 화면을 찍는 것이 아니라 고른 배율로 다시 그린다(배경 SVG·표기 캔버스 모두 또렷하다).
   통계 그림은 패널(../donut/)이 그려 메시지로 건네준다: → {donut:'shot', id, ask | parts, k} ← {donut:'shot', id, avail | blob | err} */
const SHOT = {what: innerWidth <= 860 ? 'col' : 'both', area: 'view', parts: null, k: 2, cap: true};
try{ Object.assign(SHOT, JSON.parse(localStorage.getItem('replay.shot') || '{}')); }catch(_){}
const SHOT_PARTS = [['head','경기 정보·팀 점수'],['tl','사건 막대'],['board','점수판'],['donut','도넛'],['stair','누적 그래프']];
let shotSeq = 0, shotNow = null, shotId = 0;
const shotWait = new Map();
window.addEventListener('message', e => {
  const m = e.data;
  if(e.origin !== location.origin || e.source !== routeFrame.contentWindow || !m || m.donut !== 'shot') return;
  const f = shotWait.get(m.id); if(f){ shotWait.delete(m.id); m.err ? f[1](new Error(m.err)) : f[0](m); }
});
function shotAsk(o){
  return new Promise((ok, no) => {
    if(!routeOn || !routeReady) return no(new Error('세부 통계가 열려 있지 않음'));
    const id = ++shotId; shotWait.set(id, [ok, no]);
    routeFrame.contentWindow.postMessage({donut: 'shot', id, ...o}, location.origin);
    setTimeout(() => { if(shotWait.delete(id)) no(new Error('세부 통계가 대답하지 않음')); }, 20000);
  });
}
const shotData = {};
const shotUrl = u => shotData[u] || (shotData[u] = fetch(u).then(r => r.blob()).then(b => new Promise(ok => {
  const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); })).catch(() => ''));

/* 지도 → 캔버스. area: 'view' 지금 화면 그대로 · 'all' 전장 전체 */
async function shotMap(k){
  // 판서용 핀·말은 화면 요소라 SVG 에 실어 한 번에 그린다
  let objs = null;
  if(objsEl.children.length){
    const c = objsEl.cloneNode(true);
    await Promise.all([...c.querySelectorAll('img')].concat(c.matches('img') ? [c] : []).map(async i => {
      const d = await shotUrl(i.src); d ? i.setAttribute('src', d) : i.remove(); }));
    objs = c;
  }
  const keep = [z, ox, oy], hov = routeHover;
  let out, B, zz;
  try{                                            // 여기부터 끝까지 한 번에(화면이 바뀌어 보이지 않게 — 다음 그리기 전에 되돌린다)
    routeHover = null; DPR_FORCE = k; resizeOverlay();
    if(SHOT.area === 'all') fit();
    draw(); zz = [z, ox, oy];
    const w = stage.clientWidth, h = stage.clientHeight, c = contentBox();
    B = SHOT.area === 'all' ? {x: Math.max(0, ox + c.x0 * z), y: Math.max(0, oy + c.y0 * z), w: Math.min(w, c.w * z), h: Math.min(h, c.h * z)} : {x: 0, y: 0, w, h};
    out = document.createElement('canvas'); out.width = Math.round(B.w * k); out.height = Math.round(B.h * k);
    const g = out.getContext('2d'); g.fillStyle = '#0d1119'; g.fillRect(0, 0, out.width, out.height);
    g.setTransform(k, 0, 0, k, -B.x * k, -B.y * k);
    if(bgEl.style.display !== 'none' && bgEl.naturalWidth !== undefined && bgEl.src){
      g.globalAlpha = +bgAlpha;
      g.drawImage(bgEl, ox + parseFloat(bgEl.style.left) * z, oy + parseFloat(bgEl.style.top) * z, parseFloat(bgEl.style.width) * z, parseFloat(bgEl.style.height) * z);
      g.globalAlpha = 1;
    }
    g.drawImage(dc, ox, oy, CW * z, CH * z);
    out._cv = document.createElement('canvas'); out._cv.width = cv.width; out._cv.height = cv.height; out._cv.getContext('2d').drawImage(cv, 0, 0);
  }finally{
    DPR_FORCE = 0; [z, ox, oy] = keep; routeHover = hov; resizeOverlay(); draw();
  }
  const g = out.getContext('2d');
  if(objs){
    const css = [...document.styleSheets].map(s => { try{ return [...s.cssRules].map(r => r.cssText).join('\n'); }catch(_){ return ''; } }).join('\n');
    const W = stage.clientWidth, H = stage.clientHeight, box = document.createElement('div');
    box.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;transform:translate(${zz[1]}px,${zz[2]}px) scale(${zz[0]});--fs:${getComputedStyle(document.documentElement).getPropertyValue('--fs')}`;
    box.append(objs);
    objs.querySelectorAll('.pinw').forEach(p => p.style.transform = `scale(${1 / zz[0]})`);
    const st = document.createElement('style'); st.textContent = css; box.prepend(st);
    const im = new Image();
    await new Promise(ok => { im.onload = im.onerror = ok;
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="${W}" height="${H}">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`); });
    if(im.naturalWidth) g.drawImage(im, 0, 0);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(out._cv, -B.x * k, -B.y * k);
  return out;
}
function shotCaption(){
  const name = (routeHsd && routeHsd.name || '').replace(/\.hsd$/i, '') || document.getElementById('bdMap').textContent || '';
  const t = G ? (markA != null && markB != null ? `구간 ${fmtT(markA)} ~ ${fmtT(markB)}` : `${fmtT(tCur)} 시점`) : '';
  return [name.trim(), t].filter(Boolean).join('  ·  ');
}
async function shotDraw(){
  const k = SHOT.k, stat = SHOT.what !== 'map' && routeOn && routeReady, map = SHOT.what !== 'stat' || !stat;
  const m = map ? await shotMap(k) : null;
  const s = stat ? await createImageBitmap((await shotAsk({parts: SHOT.parts, k, cap: SHOT.cap})).blob) : null;
  const pad = 10 * k, capH = SHOT.cap && m ? 30 * k : 0;
  let sw = s ? s.width : 0, sh = s ? s.height : 0, mw = m ? m.width : 0, mh = m ? m.height : 0;
  const col = SHOT.what === 'col';
  if(m && s && col){ const f = Math.max(mw, sw); mh = mh * f / mw; mw = f; sh = sh * f / sw; sw = f; }    // 위아래: 폭을 맞춘다
  let W = m && s ? (col ? mw : mw + pad + sw) : mw || sw, H = capH + (m && s ? (col ? mh + pad + sh : Math.max(mh, sh)) : mh || sh);
  const f = Math.min(1, Math.sqrt(36e6 / (W * H))), c = document.createElement('canvas');
  c.width = Math.round(W * f); c.height = Math.round(H * f);
  const g = c.getContext('2d'); g.scale(f, f);
  const cs = getComputedStyle(document.body);
  g.fillStyle = cs.getPropertyValue('--bg') || '#06101c'; g.fillRect(0, 0, W, H);
  if(capH){ g.fillStyle = cs.getPropertyValue('--ink') || '#fff'; g.font = `600 ${14 * k}px ${cs.fontFamily}`; g.textBaseline = 'middle'; g.fillText(shotCaption(), 10 * k, capH / 2, W - 20 * k); }
  if(m) g.drawImage(m, 0, capH, mw, mh);
  if(s) g.drawImage(s, m && !col ? mw + pad : 0, m && col ? capH + mh + pad : capH, sw, sh);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('PNG')), 'image/png'));
}

const shotEl = document.getElementById('shotModal'), shotMsg = document.getElementById('shotMsg');
async function shotOpen(){
  shotEl.hidden = false;
  const on = routeOn && routeReady, what = document.getElementById('shotWhat');
  for(const o of what.options) o.disabled = !on && o.value !== 'map';
  what.value = on ? SHOT.what : 'map';
  let av = []; if(on) try{ av = (await shotAsk({ask: 1})).avail; }catch(_){}
  const box = document.getElementById('shotParts');
  const want = SHOT.parts && SHOT.parts.filter(p => av.includes(p));
  SHOT.parts = want && want.length ? want : av.includes('donut') ? ['donut'] : av.includes('board') ? ['board'] : null;
  box.replaceChildren(...SHOT_PARTS.map(([key, name]) => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'checkbox'; i.checked = !!SHOT.parts && SHOT.parts.includes(key); i.disabled = !av.includes(key); l.append(i, ' ' + name);
    if(i.disabled) l.title = '지금 오른쪽 통계에 없음 — 보기에서 켜거나 영웅을 열면 고를 수 있음';
    i.onchange = () => { const p = new Set(SHOT.parts || []); i.checked ? p.add(key) : p.delete(key); SHOT.parts = p.size ? [...p] : null; shotMake(); };
    return l; }));
  document.getElementById('shotArea').value = SHOT.area; document.getElementById('shotK').value = SHOT.k; document.getElementById('shotCap').checked = SHOT.cap;
  shotMake();
}
function shotMake(){
  const n = ++shotSeq, w = document.getElementById('shotWhat').value;
  document.getElementById('shotPartsRow').hidden = w === 'map'; document.getElementById('shotAreaRow').hidden = w === 'stat';
  try{ localStorage.setItem('replay.shot', JSON.stringify(SHOT)); }catch(_){}
  shotMsg.textContent = '그리는 중…';
  shotNow = shotDraw();
  shotNow.then(b => { if(n !== shotSeq) return;
    const i = new Image(); i.onload = () => { if(n !== shotSeq) return; document.getElementById('shotPrev').replaceChildren(i);
      shotMsg.textContent = `${i.naturalWidth}×${i.naturalHeight} · ${(b.size / 1e6).toFixed(1)}MB`; setTimeout(() => URL.revokeObjectURL(i.src), 60000); };
    i.src = URL.createObjectURL(b); }).catch(e => { if(n === shotSeq) shotMsg.textContent = '그리지 못했습니다: ' + e.message; });
}
function shotClose(){ shotEl.hidden = true; shotSeq++; shotNow = null; }
for(const b of document.querySelectorAll('.shotBtn')) b.onclick = shotOpen;
document.getElementById('shotClose').onclick = shotClose;
shotEl.onclick = e => { if(e.target === shotEl) shotClose(); };
window.addEventListener('keydown', e => { if(e.key === 'Escape' && !shotEl.hidden){ e.stopImmediatePropagation(); shotClose(); } }, true);
document.getElementById('shotWhat').onchange = e => { SHOT.what = e.target.value; shotMake(); };
document.getElementById('shotArea').onchange = e => { SHOT.area = e.target.value; shotMake(); };
document.getElementById('shotK').onchange = e => { SHOT.k = +e.target.value; shotMake(); };
document.getElementById('shotCap').onchange = e => { SHOT.cap = e.target.checked; shotMake(); };
document.getElementById('shotCopy').onclick = async () => {
  try{ await navigator.clipboard.write([new ClipboardItem({'image/png': shotNow})]); shotMsg.textContent = '✔ 복사했습니다 — 카톡·디스코드·글쓰기 창에 Ctrl+V'; }
  catch(_){ shotMsg.textContent = '브라우저가 복사를 막았습니다 — 아래 그림을 오른쪽 클릭(폰은 길게) → 이미지 복사, 또는 파일로 저장'; }
};
document.getElementById('shotSave').onclick = async () => {
  try{ const b = await shotNow, a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = (shotCaption().replace(/[\\/:*?"<>|]/g, '.') || 'replay') + '.png'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); }catch(_){}
};
