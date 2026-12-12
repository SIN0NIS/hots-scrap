/* ================= 동선 통계 — 세부 통계(.hsd)를 연 경기 =================
   리플레이 세부 통계 프로그램이 만든 .hsd 를 열면(끌어놓기·열기·프로그램의 [동선 통계…] = ?src=…&stats=1)
   조작 막대의 [📊 세부 통계] 가 켜진다. 누르면 오른쪽 레일 자리에 세부 통계 보기 화면(../donut/?embed=1)이 붙는다.

   구간(⟦ ⟧ 단추·[ ] 키·타임라인을 끌기)을 정하면
     ① 지도에 그 구간의 영웅 동선을 그리고(시작 = 빈 원, 끝 = 찬 원, 뒤로 갈수록 진하게)
     ② 패널의 도넛·그래프·점수판이 그 구간 값으로 바뀐다.
   시간은 양쪽 모두 «문 열린 뒤 초» 라 그대로 넘긴다. 패널에서 범위를 바꾸면 이쪽 구간도 따라온다.
   피해·치유 기록은 .hsd 안에서 5초 칸으로 묶여 있어(2026-12-10 전 결과는 15초) 구간 끝은 그 칸 단위로 잘린다.
   앱끼리 함수를 나눠 쓰지 않으므로 패널과는 메시지로만 주고받는다(같은 출처만 받음):
     → {donut:'open', buf} 경기 열기 · {donut:'range', r:[a,b]|null} 구간
     ← {donut:'opened'|'error'} · {donut:'range', r} 패널에서 바꾼 구간 */
let routeHsd = null;            // {buf, name} — 마지막으로 연 .hsd
let routeOn = false;            // 패널을 펼쳤나
let routeReady = false;         // 패널이 이 .hsd 를 읽었나
let routeTrails = false;        // 지도에 구간 동선 — 바로 나오지 않는다: 체크하거나 [📊 세부 통계] 를 펴면 켜짐
const routeDock = document.getElementById('routeDock');
const routeFrame = document.getElementById('routeFrame');
const routeBtn = document.getElementById('routeBtn');
const routeTitle = document.getElementById('routeTitle');

function routeKeep(buf, name){
  routeHsd = {buf, name}; routeReady = false;
  routeBtn.hidden = false;
  if(routeOn) routeLoad();
}
function routeReset(){
  routeHsd = null; routeReady = false; routeBtn.hidden = true;
  if(routePopped()) routePop.close();
  if(routeOn) routeToggle(false);
}
/* 통계 화면은 오른쪽 칸(iframe) 아니면 따로 띄운 창(routePop). 어느 쪽이든 주고받는 메시지는 같다 */
let routePop = null;
const routePopped = () => !!routePop && !routePop.closed;
const routeWin = () => routePopped() ? routePop : routeFrame.contentWindow;
function routeLoad(){
  if(!routeHsd) return;
  routeReady = false;
  if(routePopped()){ routePop.postMessage({donut: 'open', buf: routeHsd.buf.slice(0)}, location.origin); return; }
  if(!routeFrame.dataset.loaded){            // 처음: 패널 페이지를 띄우고, 다 뜨면(onload) 다시 여기로
    routeFrame.dataset.loaded = '1';
    routeFrame.src = '../donut/?embed=1';
    return;
  }
  const w = routeFrame.contentWindow;
  if(w) w.postMessage({donut: 'open', buf: routeHsd.buf.slice(0)}, location.origin);
}
routeFrame.onload = () => { if(routeHsd && routeFrame.dataset.loaded) routeLoad(); };

/* 통계 칸 = 세부 통계 화면과 똑같은 PC 배치. 칸이 좁으면 화면이 폰용으로 바뀌어 비교·여러 도넛이 사라지므로,
   안쪽 화면은 늘 1040px 이상으로 두고 칸 폭에 맞춰 줄여 보여 준다. 폰(860px 이하)은 폰용 그대로. */
const DOCK_MIN = 1040, routeFit = document.getElementById('routeFit'), routeW = document.getElementById('routeW');
function routeFitFrame(){
  const w = routeFit.clientWidth, h = routeFit.clientHeight; if(!w || !h) return;
  const s = innerWidth <= 860 ? 1 : Math.min(1, w / DOCK_MIN);
  routeFrame.style.width = w / s + 'px'; routeFrame.style.height = h / s + 'px'; routeFrame.style.transform = s < 1 ? `scale(${s})` : 'none';
}
new ResizeObserver(routeFitFrame).observe(routeFit);
function routeDockW(p, keep){
  p = p >= 95 ? 100 : Math.max(30, Math.min(80, p));
  document.documentElement.style.setProperty('--dock', p + '%'); document.body.classList.toggle('dock-full', p === 100);
  const o = [...routeW.options].find(o => +o.value === Math.round(p));
  let c = routeW.querySelector('.cus'); if(c) c.remove();
  if(!o){ c = new Option(`폭 ${Math.round(p)}%`, Math.round(p)); c.className = 'cus'; routeW.prepend(c); }
  routeW.value = Math.round(p);
  if(keep){ try{ localStorage.setItem('replay.dock', p); }catch(_){} window.dispatchEvent(new Event('resize')); }
}
routeW.onchange = () => routeDockW(+routeW.value, true);
{ let v = 50; try{ v = +localStorage.getItem('replay.dock') || 50; }catch(_){} routeDockW(v);
  const sp = document.getElementById('routeSplit'); let on = false;
  const at = e => { const r = document.getElementById('mid').getBoundingClientRect(); return (r.right - e.clientX) / r.width * 100; };
  sp.addEventListener('pointerdown', e => { on = true; sp.setPointerCapture(e.pointerId); document.body.classList.add('dock-drag'); e.preventDefault(); });
  sp.addEventListener('pointermove', e => { if(on) routeDockW(Math.min(80, at(e))); });
  const up = e => { if(!on) return; on = false; document.body.classList.remove('dock-drag'); routeDockW(Math.min(80, at(e)), true); };
  sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up); }

function routeToggle(on){
  routeOn = on == null ? !routeOn : on;
  document.body.classList.toggle('route-on', routeOn && !routePopped());
  routeBtn.classList.toggle('on', routeOn);
  if(routeOn && !routeReady) routeLoad();
  if(routeOn && !routeTrails){ routeTrails = true; document.getElementById('routeTgl').checked = true; markDirty(); }
  window.dispatchEvent(new Event('resize'));         // 지도 칸 폭이 바뀌었다 — 맞춤·오버레이 다시
  requestAnimationFrame(drawSpanBand);
}
routeBtn.onclick = () => { if(routePopped()) routePop.focus(); else if(routeOn && document.body.classList.contains('dock-min')) routeMin(false); else routeToggle(); };
/* 줄이기: 얇은 띠만 남기고 지도를 넓게. 경기·구간은 그대로 이어진다 */
function routeMin(on){
  document.body.classList.toggle('dock-min', on);
  try{ localStorage.setItem('replay.dockMin', on ? '1' : '0'); }catch(_){}
  window.dispatchEvent(new Event('resize'));
}
document.getElementById('routeMinBtn').onclick = () => routeMin(true);
document.getElementById('routeStrip').onclick = () => routeMin(false);
try{ document.body.classList.toggle('dock-min', localStorage.getItem('replay.dockMin') === '1'); }catch(_){}
/* 새 창: 다른 모니터에 띄워도 구간·영웅이 지도와 같이 움직인다. 그 창을 닫으면 오른쪽 칸으로 돌아온다 */
document.getElementById('routePopBtn').onclick = () => {
  const w = window.open('../donut/?embed=1&pop=1', 'hotscrap-donut', `popup,width=${Math.min(1280, screen.availWidth - 60)},height=${Math.min(960, screen.availHeight - 80)}`);
  if(!w){ setStatus('브라우저가 새 창을 막았어요 — 주소창의 팝업 차단을 풀고 다시 누르세요'); return; }
  routePop = w; routeReady = false; document.body.classList.remove('route-on'); routeBtn.textContent = '📊 세부 통계 (새 창)';
  window.dispatchEvent(new Event('resize'));
  const iv = setInterval(() => { if(!w.closed) return; clearInterval(iv); if(routePop !== w) return;
    routePop = null; routeReady = false; routeBtn.textContent = '📊 세부 통계'; if(routeHsd) routeToggle(true); }, 500);
};
window.addEventListener('pagehide', () => { if(routePopped()) routePop.close(); });
document.getElementById('routeClose').onclick = () => routeToggle(false);
document.getElementById('routeAll').onclick = () => { clearMarks(); };

/* 고른 영웅 → 패널에 그 영웅의 도넛. lab = 선수(영웅) */
function routeHero(lab){
  if(!routeOn || !routeReady || !G || !G.heroes[lab]) return;
  const m = /^(.*)\(([^()]*)\)$/.exec(lab);
  routeWin().postMessage({donut: 'hero', player: m ? m[1] : lab, team: G.heroes[lab].team}, location.origin);
}
/* 이쪽 구간 → 패널 */
function routeSync(){
  routeLabel();
  if(!routeOn || !routeReady) return;
  const r = markA != null && markB != null && markB - markA >= 1 ? [markA, markB] : null;
  routeWin().postMessage({donut: 'range', r}, location.origin);
}
function routeLabel(){
  routeTitle.textContent = markA != null && markB != null
    ? `${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초)` : '경기 전체';
}
/* 패널 구간 → 이쪽 (패널의 [범위] 시간·타임라인 끌기). undefined = 레벨·팀별 범위라 시각으로 못 찍음 */
window.addEventListener('message', e => {
  const m = e.data;
  if(e.origin !== location.origin || e.source !== routeWin() || !m || !m.donut) return;
  if(m.donut === 'ready'){ if(routePopped()) routeLoad(); return; }       // 따로 띄운 창이 다 떴다
  if(m.donut === 'opened'){ routeReady = true; routeSync(); return; }
  if(m.donut === 'error'){ setStatus('세부 통계 패널이 파일을 읽지 못했어요: ' + m.msg); return; }
  // 패널이 처음 그릴 때 보내는 «전체» 는 무시한다(열린 뒤 이쪽 구간을 먼저 보낸다)
  if(m.donut !== 'range' || !routeReady || m.r === undefined || !G) return;
  if(m.r === null){ markA = markB = null; }
  else { markA = Math.max(0, m.r[0]); markB = Math.min(G.maxT, m.r[1]); }
  routeCache = null; drawSpanBand(); routeLabel(); markDirty();
});

/* 구간 찍기·지우기가 패널과 지도에도 닿게 — stats.js 의 함수를 감싼다(단추·키 모두 이 이름을 부른다) */
{
  const _set = setMark, _clr = clearMarks;
  setMark = function(w){ _set(w); routeCache = null; markDirty(); if(markA != null && markB != null) routeSync(); };
  clearMarks = function(){ _clr(); routeCache = null; markDirty(); routeSync(); };
}

/* 타임라인을 끌어 구간 정하기 — 4px 넘게 움직였을 때만(그냥 누르면 예전처럼 그 시각으로 이동) */
{
  const wrap = document.querySelector('#timeline .tlwrap');
  let x0 = null, drag = false;
  const tAt = x => { const r = tlRows[0].getBoundingClientRect();
    return Math.max(0, Math.min(G.maxT, (x - r.left) / r.width * G.maxT)); };
  wrap.addEventListener('pointerdown', e => {
    if(!G || e.button !== 0 || e.target.closest('button,a,input,select,.sbh,.tlnow,.tlaxis')) return;
    x0 = e.clientX; drag = false;
  });
  window.addEventListener('pointermove', e => {
    if(x0 == null || !G) return;
    if(!drag && Math.abs(e.clientX - x0) < 4) return;
    drag = true;
    const a = tAt(x0), b = tAt(e.clientX);
    markA = Math.min(a, b); markB = Math.max(a, b);
    routeCache = null; drawSpanBand(); routeLabel(); markDirty();
    setStatus(`구간 ${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초)`);
  });
  window.addEventListener('pointerup', () => {
    if(x0 == null) return;
    x0 = null;
    if(!drag) return;
    drag = false;
    // 끌기 끝의 click 이 «그 시각으로 이동» 하지 않게 한 번만 막는다
    const stop = ev => ev.stopPropagation();
    window.addEventListener('click', stop, {capture: true, once: true});
    setTimeout(() => window.removeEventListener('click', stop, {capture: true}), 0);   // click 이 안 오면(창 밖에서 놓음) 그대로 두지 않게
    if(markB - markA < 1){ markA = markB = null; drawSpanBand(); }
    routeSync();
  });
}

/* ---- 지도: 구간 동선 ----
   0.25초마다 위치를 찍어 선으로 잇는다. 한 번에 먼 거리(귀환·순간이동·부활)는 잇지 않는다.
   매 프레임 다시 계산하지 않게 월드 좌표를 구간별로 들고 있다.
   보여 줄 영웅: [동선] 고르기(모두·파랑 팀·빨강 팀) + 선수 카드(이름)를 눌러 한 명을 고르면 그 영웅만 굵게,
   나머지는 옅게. 고른 영웅은 30초마다 눈금(시각)과 진행 방향 화살표를 단다. 죽은 자리는 ✕. */
let routeCache = null;
const ROUTE_DT = 0.25, ROUTE_JUMP = 9;      // 0.25초에 9 칸 넘게 = 걸어서는 못 가는 이동
let routeWho = 'all';                        // all | t0 | t1
function routeSample(hh, a, b, dtMax){
  const n = Math.max(1, Math.min(4800, Math.ceil((b - a) / dtMax))), dt = (b - a) / n, pts = [];
  for(let i = 0; i <= n; i++){
    const t = a + i * dt, p = posAt(hh, t);
    pts.push(p && !p.dead ? [p.x, p.y, i / n, t] : (p && p.dead ? 'd' : null));
  }
  return pts;
}
function routePaths(){
  const key = markA + '|' + markB;
  if(routeCache && routeCache.key === key && routeCache.G === G) return routeCache.paths;
  const paths = [];
  for(const lab in G.heroes){
    const hh = G.heroes[lab];
    paths.push({lab, team: hh.team, pts: routeSample(hh, markA, markB, ROUTE_DT)});
  }
  routeCache = {key, G, paths};
  return paths;
}
/* 누구의 동선을 그리나: 위 초상화 줄에서 고른 영웅들 > 선수 카드로 고른 한 명 > [동선: 모두·팀] */
const routeSet = new Set();
function routeShown(P){
  if(routeSet.size) return routeSet.has(P.lab);
  if(selPlayer != null && G.heroes[selPlayer]) return P.lab === selPlayer;
  return routeWho === 'all' || routeWho === 't' + P.team;
}
const routeRGB = team => team === 0 ? '51,159,238' : '230,67,67';
/* 영웅마다 색: 팀마다 한 계열(파랑 팀 = 파랑 바탕 5가지, 빨강 팀 = 빨강 바탕 5가지)에서 조금씩 다르게.
   팀은 선 모양으로도 가른다 — 파랑 팀 실선, 빨강 팀 점선(사용자 요청 2026-12-10) */
const ROUTE_PAL = [['45,125,255', '0,190,255', '125,110,255', '0,210,200', '160,200,255'],
                   ['240,50,50', '255,125,40', '255,85,150', '190,30,85', '255,180,120']];
const routeDash = (team, w) => team ? [w * 2.4, w * 1.5] : [];
function routeCol(lab){
  const hh = G.heroes[lab]; if(!hh) return '216,178,96';
  const mates = Object.keys(G.heroes).filter(l => G.heroes[l].team === hh.team);
  return ROUTE_PAL[hh.team ? 1 : 0][Math.max(0, mates.indexOf(lab)) % 5];
}
/* 패널 머리 아래 초상화 줄: 누르면 그 영웅 동선 켬/끔(여럿 가능), 테두리 = 지도 위 선 색 */
let routeChipsG = null;
function routeChips(){
  const box = document.getElementById('routeHeroes');
  if(!box || !G || !G.heroes) return;
  if(routeChipsG !== G){
    routeChipsG = G; routeSet.clear(); box.innerHTML = '';
    const labs = Object.keys(G.heroes).sort((a, b) => G.heroes[a].team - G.heroes[b].team);
    labs.forEach((lab, i) => {
      const hh = G.heroes[lab], b = document.createElement('button');
      b.className = 'rchip t' + hh.team; b.dataset.lab = lab; b.title = lab + ' — 이 영웅 동선만 + 오른쪽에 이 영웅 도넛 (여러 명 고를 수 있음)';
      b.style.setProperty('--rc', `rgb(${routeCol(lab)})`);
      if(hh.img && hh.img.src) b.innerHTML = `<img src="${hh.img.src}" alt="">`; else b.textContent = lab.slice(0, 2);
      b.onclick = () => { if(routeSet.has(lab)) routeSet.delete(lab); else { routeSet.add(lab); routeHero(lab); } routeChips(); markDirty(); };
      if(i && hh.team !== G.heroes[labs[i - 1]].team) box.appendChild(Object.assign(document.createElement('span'), {className: 'rsep'}));
      box.appendChild(b);
    });
    const clr = document.createElement('button'); clr.className = 'mini rclr'; clr.textContent = '모두';
    clr.title = '고른 영웅을 지우고 [동선: …] 대로'; clr.onclick = () => { routeSet.clear(); routeChips(); markDirty(); };
    box.appendChild(clr);
  }
  box.querySelectorAll('.rchip').forEach(b => b.classList.toggle('on', routeSet.has(b.dataset.lab)));
  box.classList.toggle('picked', routeSet.size > 0);
  routeWhoLabel();
}
/* 지도 아래 [구간 동선] 옆 [영웅 ▾]: 어떤 영웅의 동선을 그릴지 — 패널을 안 펴도 고를 수 있게. 위 초상화 줄과 같은 고르기(routeSet) */
const routeWhoBtn = document.getElementById('routeWhoBtn'), routeWhoPop = document.getElementById('routeWhoPop');
function routeWhoLabel(){
  if(!routeWhoBtn) return;
  routeWhoBtn.textContent = (routeSet.size ? `영웅 ${routeSet.size}명` : routeWho === 't0' ? '파랑 팀' : routeWho === 't1' ? '빨강 팀' : '모든 영웅') + ' ▾';
}
function routeWhoBuild(){
  if(!G || !G.heroes) return;
  const labs = Object.keys(G.heroes).sort((a, b) => G.heroes[a].team - G.heroes[b].team);
  const sw = lab => { const t = G.heroes[lab].team;
    return `<svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="rgb(${routeCol(lab)})" stroke-width="3"${t ? ' stroke-dasharray="7 4"' : ''}/></svg>`; };
  routeWhoPop.innerHTML = `<div class="rwrow">${[['all', '모두'], ['t0', '파랑 팀'], ['t1', '빨강 팀']].map(([v, n]) =>
      `<button class="mini${!routeSet.size && routeWho === v ? ' on' : ''}" data-who="${v}">${n}</button>`).join('')}</div>`
    + labs.map(lab => `<label class="rwh t${G.heroes[lab].team}"><input type="checkbox" data-lab="${lab.replace(/"/g, '&quot;')}"${routeSet.has(lab) ? ' checked' : ''}>${sw(lab)}<span>${lab}</span></label>`).join('');
  routeWhoPop.querySelectorAll('[data-who]').forEach(b => b.onclick = () => {
    routeWho = b.dataset.who; const sel = document.getElementById('routeWho'); if(sel) sel.value = routeWho;
    routeSet.clear(); routeChips(); routeWhoBuild(); markDirty(); });
  routeWhoPop.querySelectorAll('input[data-lab]').forEach(c => c.onchange = () => {
    c.checked ? routeSet.add(c.dataset.lab) : routeSet.delete(c.dataset.lab);
    if(!routeTrails){ routeTrails = true; document.getElementById('routeTgl').checked = true; }
    routeChips(); routeWhoBuild(); markDirty(); });
}
if(routeWhoBtn){
  routeWhoBtn.onclick = e => { e.stopPropagation(); routeWhoPop.hidden = !routeWhoPop.hidden; if(!routeWhoPop.hidden) routeWhoBuild(); };
  document.addEventListener('pointerdown', e => { if(!routeWhoPop.hidden && !e.target.closest('#routeWhoPop,#routeWhoBtn')) routeWhoPop.hidden = true; });
}
function routeLine(S, P, w, alpha, bands){
  for(let k = 0; k < bands; k++){
    ctx.beginPath();
    let prev = null, any = false, pen = false;      // 이어진 길은 한 줄로(점선 무늬가 끊기지 않게)
    for(const q of P.pts){
      if(!Array.isArray(q)){ prev = null; pen = false; continue; }
      const band = Math.min(bands - 1, Math.floor(q[2] * bands));
      if(prev && band === k && Math.hypot(q[0] - prev[0], q[1] - prev[1]) <= ROUTE_JUMP){
        const b = S(q[0], q[1]);
        if(!pen){ const a = S(prev[0], prev[1]); ctx.moveTo(a[0], a[1]); pen = true; }
        ctx.lineTo(b[0], b[1]); any = true;
      } else pen = false;
      prev = q;
    }
    if(!any) continue;
    const f = bands > 1 ? 0.3 + 0.7 * (k + 1) / bands : 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(10,14,22,${0.55 * alpha})`; ctx.lineWidth = w + 3 * DPR; ctx.stroke();
    ctx.setLineDash(routeDash(P.team, w));
    ctx.strokeStyle = `rgba(${routeCol(P.lab)},${f * alpha})`; ctx.lineWidth = w; ctx.stroke();
    ctx.setLineDash([]);
  }
}
function routeEnds(S, P, ss, alpha){
  const rgb = routeCol(P.lab), img = G.heroes[P.lab] && G.heroes[P.lab].img;
  const first = P.pts.find(Array.isArray), last = [...P.pts].reverse().find(Array.isArray);
  ctx.globalAlpha = alpha;
  if(first){ const [x, y] = S(first[0], first[1]);
    ctx.beginPath(); ctx.arc(x, y, 6 * ss, 0, 7);
    ctx.lineWidth = 3 * ss; ctx.strokeStyle = `rgba(${rgb},.95)`; ctx.fillStyle = 'rgba(10,14,22,.85)'; ctx.fill(); ctx.stroke(); }
  if(last){ const [x, y] = S(last[0], last[1]), r = 9 * ss;   // 끝: 그 영웅 초상화 + 선 색 테두리 — 누구 길인지
    if(img && img.complete && img.naturalWidth){
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); ctx.restore();
    } else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = `rgb(${rgb})`; ctx.fill(); }
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 4.5 * ss; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.stroke();
    ctx.lineWidth = 2.5 * ss; ctx.strokeStyle = `rgb(${rgb})`; ctx.stroke(); }
  // 죽은 자리: 살아 있던 마지막 점에 ✕
  for(let i = 1; i < P.pts.length; i++){
    if(P.pts[i] === 'd' && Array.isArray(P.pts[i - 1])){
      const [x, y] = S(P.pts[i - 1][0], P.pts[i - 1][1]), r = 5 * ss;
      ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
      ctx.lineWidth = 4.5 * ss; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.stroke();
      ctx.lineWidth = 2.2 * ss; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
/* 고른 영웅: 30초마다 눈금 + 시각, 그 사이 진행 방향 화살표 */
function routeTicks(S, P, ss){
  const step = (markB - markA) > 600 ? 60 : 30;
  ctx.font = `${Math.round(10 * ss + 2)}px ui-monospace,monospace`; ctx.textBaseline = 'bottom';
  let next = Math.ceil(markA / step) * step, nextA = markA + step / 2;
  for(let i = 1; i < P.pts.length; i++){
    const q = P.pts[i], p = P.pts[i - 1];
    if(!Array.isArray(q) || !Array.isArray(p)) continue;
    const t = q[3];
    if(false && t >= nextA){     // 화살표는 routeArrows 가 그린다
      nextA += step;
      const a = S(p[0], p[1]), b = S(q[0], q[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), r = 6 * ss;
      if(Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5){
        ctx.save(); ctx.translate(b[0], b[1]); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r, -r * 0.8); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r, r * 0.8); ctx.closePath();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.lineWidth = 1.5 * ss; ctx.fill(); ctx.stroke(); ctx.restore();
      }
    }
    if(t >= next){
      next += step;
      const [x, y] = S(q[0], q[1]);
      ctx.beginPath(); ctx.arc(x, y, 3.2 * ss, 0, 7); ctx.fillStyle = '#d8b260'; ctx.fill();
      ctx.lineWidth = 1.5 * ss; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.stroke();
      const s = fmtT(t);
      ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(10,14,22,.85)'; ctx.strokeText(s, x + 5 * ss, y - 3 * ss);
      ctx.fillStyle = '#f0e2bd'; ctx.fillText(s, x + 5 * ss, y - 3 * ss);
    }
  }
}
/* 진행 방향 화살표: 길을 따라 걸은 거리 ARROW_GAP 칸마다 하나, 그 영웅 색. 순간이동(점프) 구간은 건너뛴다.
   (바라보는 방향은 기록에 없어 움직인 방향으로 그린다) */
const ARROW_GAP = 9;
function routeArrows(S, P, ss, size){
  const rgb = routeCol(P.lab), r = size * ss;
  let acc = ARROW_GAP / 2;
  for(let i = 1; i < P.pts.length; i++){
    const q = P.pts[i], p = P.pts[i - 1];
    if(!Array.isArray(q) || !Array.isArray(p)) continue;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if(d > ROUTE_JUMP) continue;
    acc += d;
    if(acc < ARROW_GAP) continue;
    acc = 0;
    // 방향은 조금 앞뒤 점으로(0.25초 한 칸은 흔들림)
    const a0 = P.pts[Math.max(0, i - 2)], b0 = P.pts[Math.min(P.pts.length - 1, i + 2)];
    const A = Array.isArray(a0) ? a0 : p, B = Array.isArray(b0) ? b0 : q;
    const sa = S(A[0], A[1]), sb = S(B[0], B[1]), at = S(q[0], q[1]);
    if(Math.hypot(sb[0] - sa[0], sb[1] - sa[1]) < 0.5) continue;
    ctx.save(); ctx.translate(at[0], at[1]); ctx.rotate(Math.atan2(sb[1] - sa[1], sb[0] - sa[0]));
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r, -r * 0.85); ctx.lineTo(-r * 0.35, 0); ctx.lineTo(-r, r * 0.85); ctx.closePath();
    ctx.fillStyle = `rgb(${rgb})`; ctx.strokeStyle = 'rgba(10,14,22,.95)'; ctx.lineWidth = 1.6 * ss; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
/* 머문 곳: 구간 동안 5칸 격자마다 머문 시간(0.25초 표본 수). 고른 영웅이 있으면 그 영웅만, 없으면 [동선] 고르기의 영웅 모두.
   가장 오래 머문 칸 = 진하게. 팀이 하나면 그 팀 색, 섞이면 금색. */
let routeHeat = false;
const HEAT_CELL = 5;
function drawRouteHeat(S, ss){
  const ps = routePaths().filter(routeShown);
  if(!ps.length) return;
  const grid = new Map(); let mx = 0;
  for(const P of ps) for(const q of P.pts){
    if(!Array.isArray(q)) continue;
    const k = Math.floor(q[0] / HEAT_CELL) + ',' + Math.floor(q[1] / HEAT_CELL);
    const v = (grid.get(k) || 0) + 1; grid.set(k, v); if(v > mx) mx = v;
  }
  const teams = new Set(ps.map(P => P.team)), rgb = teams.size === 1 ? routeRGB([...teams][0]) : '216,178,96';
  ctx.save();
  for(const [k, v] of grid){
    const [gx, gy] = k.split(',').map(Number);
    const a = S(gx * HEAT_CELL, (gy + 1) * HEAT_CELL), b = S((gx + 1) * HEAT_CELL, gy * HEAT_CELL);
    ctx.fillStyle = `rgba(${rgb},${(0.22 + 0.6 * Math.log1p(v) / Math.log1p(mx)).toFixed(3)})`;   // 로그: 우물 앞에 서 있던 시간이 나머지를 묻지 않게
    ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  }
  ctx.restore();
}
function drawRouteTrails(S, ss){
  if(routeChipsG !== G) routeChips();
  routePickDraw(S, ss);
  if(!routeTrails || markA == null || markB == null || markB - markA < 1) return;
  if(routeHeat){ drawRouteHeat(S, ss); return; }
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const all = routePaths().filter(routeShown);
  // 보이는 영웅이 적을수록 굵게, 셋 이하면 30초 눈금·방향 화살표도
  const w = (all.length <= 1 ? 5 : all.length <= 3 ? 4 : 3) * ss;
  for(const P of all) routeLine(S, P, w, 1, 6);
  for(const P of all) routeArrows(S, P, ss, all.length <= 3 ? 6 : 4.5);
  if(all.length <= 3) for(const P of all) routeTicks(S, P, ss);
  for(const P of all) routeEnds(S, P, ss * (all.length <= 3 ? 1.2 : 1), 1);
  routeHandlesDraw(S, ss);
  routeHoverDraw(S, ss);
  ctx.restore();
}
document.getElementById('routeTgl').onchange = e => { routeTrails = e.target.checked; markDirty(); };
document.getElementById('routeWho').onchange = e => { routeWho = e.target.value; routeSet.clear(); routeChips(); markDirty(); };
document.getElementById('routeHeat').onchange = e => { routeHeat = e.target.checked; markDirty(); };
{ const _as = applySel; applySel = function(){ _as(); markDirty(); if(selPlayer) routeHero(selPlayer); }; }   // 선수 카드로 한 명 고르기 → 다시 그림

/* ---- 지도에서 동선 위를 눌러 구간 정하기 ----
   [📍 지도에서 고르기] 를 켜고: 영웅이 지나간 길 위를 한 번 = 시작, 한 번 더 = 끝.
   같은 곳을 여러 번 지났다면 시작은 «지금 재생 시각에 가장 가까운 지나감», 끝은 «시작 뒤 처음 지나감».
   고른 영웅(선수 카드)이 없으면 누른 곳에 가장 가까이 지나간 영웅을 고른다. 켜 있는 동안은 그 영웅의
   경기 전체 길이 옅게 깔린다. 세 번째 누름은 새 시작. Esc 또는 단추로 끈다. */
let routePick = false, routePickStage = 0, routePickHover = null;
let routeAnchor = null;                       // 시작·끝 손잡이를 놓을 영웅(고르기로 정한 영웅)
let routePickOne = false, routePickPrev = null;                     // [📍 끝] 또는 끝이 이미 있을 때 [📍 시작]: 한 번만 고르고 끝
const routePickBtn = document.getElementById('routePick');
let routeFull = null;                         // {G, lab -> 0.5초 간격 [x,y,_,t]|'d'|null}
function routeFullPath(lab){
  if(!routeFull || routeFull.G !== G) routeFull = {G, by: {}};
  if(!routeFull.by[lab]) routeFull.by[lab] = routeSample(G.heroes[lab], 0, G.maxT, 0.5);
  return routeFull.by[lab];
}
function routeToWorld(e){
  const r = stage.getBoundingClientRect();
  const px = (e.clientX - r.left - ox) / z, py = (e.clientY - r.top - oy) / z, B = VB;
  const s = Math.min(CW / (B.maxX - B.minX), CH / (B.maxY - B.minY));
  const ox2 = (CW - (B.maxX - B.minX) * s) / 2, oy2 = (CH - (B.maxY - B.minY) * s) / 2;
  return {x: (px - ox2) / s + B.minX, y: (CH - py - oy2) / s + B.minY, unit: 1 / (s * z)};   // unit: 화면 1px = 월드 몇 칸
}
/* 그 자리를 지나간 때들: 반경 안 점이 이어진 묶음마다 가장 가까운 순간 하나 */
function routePasses(lab, w, R){
  const pts = routeFullPath(lab), out = [];
  let cur = null;
  for(const q of pts){
    const d = Array.isArray(q) ? Math.hypot(q[0] - w.x, q[1] - w.y) : Infinity;
    if(d <= R){ if(!cur || d < cur.d) cur = cur ? Object.assign(cur, {d, t: q[3]}) : {d, t: q[3]}; }
    else if(cur){ out.push(cur); cur = null; }
  }
  if(cur) out.push(cur);
  // 0.5초 표본 사이를 1/8초로 다듬는다
  for(const c of out){
    let best = c;
    for(let t = c.t - 0.5; t <= c.t + 0.5; t += 0.125){
      const p = posAt(G.heroes[lab], t);
      if(p && !p.dead){ const d = Math.hypot(p.x - w.x, p.y - w.y); if(d < best.d) best = {d, t}; }
    }
    c.t = Math.max(0, Math.min(G.maxT, best.t)); c.d = best.d;
  }
  return out;
}
function routePickAt(e, commit){
  const w = routeToWorld(e), R = Math.max(2.5, 16 * w.unit);
  let lab = selPlayer != null && G.heroes[selPlayer] ? selPlayer : null;
  const labs = lab != null ? [lab] : Object.keys(G.heroes).filter(l => routeShown({lab: l, team: G.heroes[l].team}));
  let best = null;
  for(const l of labs){
    let ps = routePasses(l, w, R);
    if(routePickStage === 1) ps = ps.filter(p => p.t > markA + 1);
    if(!ps.length) continue;
    // 끝만·시작만 다시 고르면 원래 끝·시작에 가까운 지나감, 처음 고를 땐 끝 = 시작 뒤 처음, 시작 = 지금 재생 시각에 가까운 지나감
    const near = c => ps.reduce((a, b) => Math.abs(b.t - c) < Math.abs(a.t - c) ? b : a);
    const pick = routePickStage === 1 ? (routePickOne && routePickPrev != null ? near(routePickPrev) : ps[0])
      : near(routePickOne && routePickPrev != null ? routePickPrev : tCur);
    const score = lab != null ? 0 : pick.d;
    if(!best || score < best.score) best = {lab: l, t: pick.t, score};
  }
  if(!commit){ routePickHover = best; markDirty(); return; }
  if(!best){ setStatus(routePickStage === 1 ? '시작 뒤로 그 자리를 지나간 적이 없어요 — 길 위(옅은 선)를 누르세요' : '여기를 지나간 영웅이 없어요 — 길 위를 누르세요'); return; }
  if(lab == null && !routeSet.size){ selPlayer = best.lab; applySel(); }
  routeAnchor = best.lab;
  if(routePickStage !== 1){
    markA = best.t; seekTo(best.t);
    if(routePickOne && markB != null && markB > markA + 1){      // 시작만 옮김
      routeCache = null; drawSpanBand(); routeSync(); routePickSet(false);
      setStatus(`구간 ${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초) — 시작·끝 원을 끌어 옮길 수 있어요`);
      routeLabel(); markDirty(); return;
    }
    markB = null; routePickStage = 1;
    drawSpanBand();
    setStatus(`시작 ${fmtT(best.t)} — 이제 끝낼 곳을 길 위에서 누르세요`);
  } else {
    markB = best.t; routePickStage = 2;
    if(!routeTrails){ routeTrails = true; document.getElementById('routeTgl').checked = true; }
    routeCache = null; drawSpanBand(); routeSync();
    routePickSet(false);
    setStatus(`구간 ${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초) — 시작·끝 원을 끌어 옮길 수 있어요`);
  }
  routePickHover = null; routeLabel(); markDirty();
}
function routePickSet(on, which){
  routePick = on; routePickHover = null;
  routePickStage = on && which === 'end' ? 1 : 0;
  routePickOne = on && (which === 'end' || (markA != null && markB != null && markB > markA + 1));
  routePickPrev = which === 'end' ? markB : markA;
  routePickBtn.classList.toggle('on', on && which !== 'end');
  routePickEndBtn.classList.toggle('on', on && which === 'end');
  stage.classList.toggle('picking', on);
  if(on) setStatus(selPlayer != null ? '동선 위를 눌러 시작을 고르세요 (Esc: 그만)' : '영웅이 지나간 길 위를 눌러 시작을 고르세요 — 선수 이름을 먼저 누르면 그 영웅만 (Esc: 그만)');
  markDirty();
}
const routePickEndBtn = document.getElementById('routePickEnd');
routePickBtn.onclick = () => { if(!G) return; routePickSet(!(routePick && !routePickEndBtn.classList.contains('on')), 'start'); };
routePickEndBtn.onclick = () => {
  if(!G) return;
  if(markA == null){ routePickSet(true, 'start'); return; }       // 시작이 없으면 시작부터
  const on = !(routePick && routePickEndBtn.classList.contains('on'));
  routePickSet(on, 'end');
  if(on) setStatus(`끝을 고르세요 — 시작 ${fmtT(markA)} 뒤에 지나간 길 위 (Esc: 그만)`);
};

/* ---- 시작·끝 손잡이: 구간이 있으면 그 영웅 길 위 시작(초록)·끝(빨강) 원. 끌면 그 영웅이 지나간 길을 따라 옮겨진다 ----
   손잡이 영웅 = 보이는 영웅이 하나면 그 영웅, 아니면 고르기로 정한 영웅(routeAnchor). 놓으면 패널 통계를 다시 맞춘다. */
function routeHandleLab(){
  if(!G || markA == null || markB == null || markB - markA < 1 || !routeTrails || routeHeat) return null;
  const shown = Object.keys(G.heroes).filter(l => routeShown({lab: l, team: G.heroes[l].team}));
  if(shown.length === 1) return shown[0];
  return routeAnchor && shown.includes(routeAnchor) ? routeAnchor : null;
}
function routeHandlePos(lab, t){
  // 죽어 있던 때면 가까운 살아 있던 때로
  for(const d of [0, -0.25, 0.25, -0.5, 0.5, -1, 1, -2, 2]){ const p = posAt(G.heroes[lab], t + d); if(p && !p.dead) return p; }
  return null;
}
let routeDrag = null;
function routeHandleHit(e){
  const lab = routeHandleLab(); if(!lab) return null;
  const r = stage.getBoundingClientRect(), mx = (e.clientX - r.left) * DPR, my = (e.clientY - r.top) * DPR;
  let best = null;
  for(const [which, t] of [['end', markB], ['start', markA]]){
    const p = routeHandlePos(lab, t); if(!p) continue;
    const q = proj(p.x, p.y), x = (q[0] * z + ox) * DPR, y = (q[1] * z + oy) * DPR, d = Math.hypot(x - mx, y - my);
    if(d < 16 * DPR && (!best || d < best.d)) best = {which, lab, d};
  }
  return best;
}
function routeDragTo(e){
  const D = routeDrag, w = routeToWorld(e), pts = routeFullPath(D.lab);
  const cur = D.which === 'start' ? markA : markB;
  const lo = D.which === 'start' ? 0 : markA + 1, hi = D.which === 'start' ? markB - 1 : G.maxT;
  let best = null;
  for(const q of pts){
    if(!Array.isArray(q) || q[3] < lo || q[3] > hi) continue;
    const sc = Math.hypot(q[0] - w.x, q[1] - w.y) + 0.04 * Math.abs(q[3] - cur);   // 같은 곳을 여러 번 지났으면 지금 시각에 가까운 쪽
    if(!best || sc < best.sc) best = {sc, t: q[3]};
  }
  if(!best) return;
  let t = best.t, bd = Infinity;                       // 0.5초 표본 사이를 1/8초로
  for(let u = best.t - 0.5; u <= best.t + 0.5; u += 0.125){
    if(u < lo || u > hi) continue;
    const p = posAt(G.heroes[D.lab], u);
    if(p && !p.dead){ const d = Math.hypot(p.x - w.x, p.y - w.y); if(d < bd){ bd = d; t = u; } }
  }
  if(D.which === 'start') markA = t; else markB = t;
  routeCache = null; drawSpanBand(); routeLabel(); markDirty();
}
window.addEventListener('pointerdown', e => {
  if(e.button !== 0 || !G || !e.target.closest || !e.target.closest('#stage') || e.target.closest('#zbar,#tgl,#tbar,#quickmenu')) return;
  const h = routeHandleHit(e); if(!h) return;
  routeDrag = h; e.stopPropagation(); e.preventDefault();
  stage.classList.add('dragging-mark');
}, true);
window.addEventListener('pointermove', e => {
  if(routeDrag){ e.stopPropagation(); if(!routeDrag.raf) routeDrag.raf = requestAnimationFrame(() => { if(routeDrag){ routeDrag.raf = 0; routeDragTo(e); } }); return; }
  if(G && e.target.closest && e.target.closest('#stage')) stage.classList.toggle('over-mark', !!routeHandleHit(e));
}, true);
window.addEventListener('pointerup', e => {
  if(!routeDrag) return;
  e.stopPropagation(); routeDragTo(e); routeDrag = null; stage.classList.remove('dragging-mark');
  routeSync(); setStatus(`구간 ${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초)`);
}, true);
function routeHandlesDraw(S, ss){
  const lab = routeHandleLab(); if(!lab) return;
  for(const [which, t, col, txt] of [['start', markA, '70,200,110', '시작'], ['end', markB, '235,80,80', '끝']]){
    const p = routeHandlePos(lab, t); if(!p) continue;
    const [x, y] = S(p.x, p.y), r = 11 * ss, on = routeDrag && routeDrag.which === which;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = `rgba(${col},${on ? .55 : .3})`; ctx.fill();
    ctx.lineWidth = 4.5 * ss; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.stroke();
    ctx.lineWidth = 2.6 * ss; ctx.strokeStyle = `rgb(${col})`; ctx.stroke();
    const s = `${txt} ${fmtT(t)}`;
    ctx.font = `bold ${Math.round(10 * ss + 3)}px ui-monospace,monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(10,14,22,.95)'; ctx.strokeText(s, x, y - r - 3 * ss);
    ctx.fillStyle = `rgb(${col})`; ctx.fillText(s, x, y - r - 3 * ss); ctx.textAlign = 'start';
  }
}
{
  let down = null;
  stage.addEventListener('pointerdown', e => { if(routePick && e.button === 0 && !e.target.closest('#zbar,#tgl,#tbar,#quickmenu')) down = {x: e.clientX, y: e.clientY}; }, true);
  stage.addEventListener('pointerup', e => {
    if(!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if(routePick && G && moved < 5) routePickAt(e, true);
  }, true);
  let raf = 0;
  stage.addEventListener('pointermove', e => {
    if(!routePick || !G || down || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; routePickAt(e, false); });
  });
  window.addEventListener('keydown', e => { if(e.key === 'Escape' && routePick){ routePickSet(false); setStatus('지도에서 고르기를 껐습니다'); } });
}
function routePickDraw(S, ss){
  if(!routePick || !G) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lab = selPlayer != null && G.heroes[selPlayer] ? selPlayer : routePickHover && routePickHover.lab;
  if(lab != null){                             // 그 영웅의 경기 전체 길 — 어디를 누를 수 있는지
    const pts = routeFullPath(lab).map(q => Array.isArray(q) ? [q[0], q[1], 1, q[3]] : q);
    routeLine(S, {lab, team: G.heroes[lab].team, pts}, 2.2 * ss, 0.28, 1);
  }
  const h = routePickHover;
  if(h){
    const p = posAt(G.heroes[h.lab], h.t);
    if(p){ const [x, y] = S(p.x, p.y);
      ctx.beginPath(); ctx.arc(x, y, 8 * ss, 0, 7);
      ctx.lineWidth = 3 * ss; ctx.strokeStyle = '#d8b260'; ctx.stroke();
      const s = (routePickStage === 1 ? '끝 ' : '시작 ') + fmtT(h.t);
      ctx.font = `${Math.round(11 * ss + 3)}px ui-monospace,monospace`; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.strokeText(s, x + 10 * ss, y - 6 * ss);
      ctx.fillStyle = '#f0e2bd'; ctx.fillText(s, x + 10 * ss, y - 6 * ss); }
  }
  ctx.restore();
}

/* ---- 체력·보호막·기력 (.hsd 의 h.vit, 1초마다 — 세부 통계 프로그램의 위치 보강판이 읽은 값) ----
   영웅 초상화 아래에 막대: 초록 = 체력, 흰 = 보호막(체력 위에 덧붙임), 파랑 = 마나·기력. 기록이 없는 .hsd 는 그대로. */
let vitShow = true;
function routeExtras(G, hsd){
  const players = (G.raw && G.raw.players) || [];
  let n = 0;
  for(const h of hsd.heroes || []){
    const pl = players[h.p - 1]; if(!pl) continue;
    const hh = G.heroes[`${pl.name}(${pl.hero})`]; if(!hh) continue;
    const T0 = (G.raw && G.raw.gates_open_loop) || 0;
    if(h.vit && h.vit.l && h.vit.l.length){
      hh.vit = {t: h.vit.l.map(l => (l - T0) / 16), hp: h.vit.hp, mx: h.vit.mx, sh: h.vit.sh, en: h.vit.en,
                enMax: Math.max(1, ...h.vit.en)};
      for(const k in h.vit) if(!(k in hh.vit) && k !== 'l') hh.vit[k] = h.vit[k];   // 속도·상태 눈금 합(st, ro, …)
      n++;
    }
    if(h.quest) hh.quest = h.quest;
  }
  G.vitN = n;
}
function vitAt(v, t){
  const T = v.t; if(!T.length || t < T[0]) return -1;
  let lo = 0, hi = T.length - 1;
  if(t >= T[hi]) return t - T[hi] < 2 ? hi : -1;
  while(hi - lo > 1){ const m = (lo + hi) >> 1; if(T[m] <= t) lo = m; else hi = m; }
  return lo;
}
/* 퀘스트: 목표가 있는 첫 퀘스트의 진행을 초상화 둘레 금색 호로(다 채우면 초록) */
/* q = [talent, target, cap, [[loop, n], ...] or null (not countable), flag, {x: loop} (exact completion, in the replay)] */
function questAt(q, t){
  const T0 = (G.raw && G.raw.gates_open_loop) || 0;
  if(q[5] && q[5].x) return (q[5].x - T0) / 16 <= t ? q[1] : (Array.isArray(q[3]) ? questRaw(q, t, T0) : 0);
  return Array.isArray(q[3]) ? questRaw(q, t, T0) : 0;
}
function questRaw(q, t, T0){
  let v = 0; for(const [l, n] of q[3]){ if((l - T0) / 16 > t) break; v = n; } return v;
}
function drawQuest(hh, px, py, r, ss){
  const q = (hh.quest || []).find(q => q[1] && (Array.isArray(q[3]) || (q[5] && q[5].x))); if(!q) return;
  const f = Math.min(1, questAt(q, tCur) / q[1]); if(f <= 0) return;
  ctx.beginPath(); ctx.arc(px, py, r + 6.5 * ss, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
  ctx.lineWidth = 3.2 * ss; ctx.strokeStyle = f >= 1 ? '#4dbc92' : '#d8b260'; ctx.stroke();
}
function drawVitals(hh, px, py, r, ss){
  if(!vitShow) return;
  if(hh.quest) drawQuest(hh, px, py, r, ss);
  const v = hh.vit; if(!v) return;
  const i = vitAt(v, tCur); if(i < 0) return;
  const mx = v.mx[i] || 0; if(mx <= 0) return;
  const hp = Math.max(0, v.hp[i]), sh = Math.max(0, v.sh[i] || 0);
  const W = r * 2.1, H = 4.2 * ss, x = px - W / 2, y = py + r + 5 * ss;
  const tot = Math.max(mx, hp + sh);
  ctx.fillStyle = 'rgba(10,14,22,.85)'; ctx.fillRect(x - ss, y - ss, W + 2 * ss, H + 2 * ss + (v.enMax > 1 ? 3 * ss : 0));
  const f = hp / tot;
  ctx.fillStyle = f > 0.5 ? '#4dbc92' : f > 0.25 ? '#d8b260' : '#e64343';
  ctx.fillRect(x, y, W * f, H);
  if(sh > 0){ ctx.fillStyle = '#e8eef6'; ctx.fillRect(x + W * f, y, W * sh / tot, H); }
  if(v.enMax > 1){ ctx.fillStyle = '#4a9eff'; ctx.fillRect(x, y + H + ss, W * Math.max(0, v.en[i]) / v.enMax, 2 * ss); }
  // 그 1초 동안 걸린 군중 제어(1/8초 눈금 합이 늘었으면): 초상화 위에 글자
  if(i + 1 < v.t.length){
    const on = VIT_CC.filter(c => v[c[0]] && v[c[0]][i + 1] > v[c[0]][i]);
    if(on.length) vitTop.push({s: on.map(c => c[1]).join('·'), col: on[0][2], x: px, y: py - r - 6 * ss, ss});
  }
}
let vitTop = [];
function drawVitalsTop(){
  for(const L of vitTop){
    ctx.font = `bold ${Math.round(10 * L.ss + 2)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3 * L.ss; ctx.strokeStyle = 'rgba(10,14,22,.95)'; ctx.strokeText(L.s, L.x, L.y);
    ctx.fillStyle = L.col; ctx.fillText(L.s, L.x, L.y);
  }
  ctx.textAlign = 'start'; vitTop = [];
}
const VIT_CC = [['st', '기절', '#ffd27a'], ['ts', '시간 정지', '#ffd27a'], ['sx', '정지', '#ffd27a'], ['zz', '수면', '#ffd27a'], ['fe', '공포', '#ffd27a'],
  ['ta', '도발', '#ff9a7a'], ['ro', '속박', '#7fe0a0'], ['si', '침묵', '#c79bff'], ['bl', '실명', '#d0d0d0'], ['sl', '둔화', '#8cc8ff'], ['vu', '취약', '#ff8a8a']];


/* ---- 구간 세밀 조절 (사용자 요청 2026-12-10) ----
   1) 타임라인 금색 띠 양끝 손잡이(.sbh)를 끌어 시작·끝 옮기기
   2) 구간이 있으면 타임라인 아래 #spanFine: 구간 앞뒤만 크게 펼친 막대. 양끝 손잡이 끌기 · ◀ ▶ 1초(Shift 0.25초) ·
      막대의 다른 곳을 누르거나 끌면 재생 위치 이동 · [▶ 구간 재생] = 구간 시작으로 가서 재생
   보이는 범위(sfLo~sfHi)는 끄는 동안 고정 — 손잡이가 손을 따라가게. 놓을 때 패널 통계를 맞춘다(routeSync). */
let sfLo = 0, sfHi = 1, sfDrag = null;
const sfEl = document.getElementById('spanFine'), sfTrack = document.getElementById('sfTrack');
function sfRange(){
  const pad = Math.max(10, (markB - markA) * 0.15);
  sfLo = Math.max(0, markA - pad); sfHi = Math.min(G.maxT, markB + pad);
  if(sfHi - sfLo < 5) sfHi = Math.min(G.maxT, sfLo + 5);
}
function sfTicks(){
  const box = document.getElementById('sfTicks'), span = sfHi - sfLo;
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find(s => span / s <= 12) || 600;
  let h = '';
  for(let t = Math.ceil(sfLo / step) * step; t <= sfHi; t += step){
    const x = (t - sfLo) / span * 100;
    h += `<i style="left:${x}%"></i><b style="left:${x}%">${fmtT(t)}</b>`;
  }
  box.innerHTML = h;
}
function sfUpdate(){
  const on = !!(G && markA != null && markB != null && markB - markA >= 1);
  if(sfEl.hidden === on){ sfEl.hidden = !on; window.dispatchEvent(new Event('resize')); }
  if(!on) return;
  if(!sfDrag || sfDrag.which === 'now'){
    const lo = sfLo, hi = sfHi; sfRange();
    if(lo !== sfLo || hi !== sfHi) sfTicks();
  }
  const X = t => Math.max(0, Math.min(100, (t - sfLo) / (sfHi - sfLo) * 100));
  const band = document.getElementById('sfBand');
  band.style.left = X(markA) + '%'; band.style.width = (X(markB) - X(markA)) + '%';
  sfTrack.querySelector('.sfh.a').style.left = X(markA) + '%';
  sfTrack.querySelector('.sfh.b').style.left = X(markB) + '%';
  document.getElementById('sfNow').style.left = X(tCur) + '%';
  document.getElementById('sfA').textContent = fmtT(markA);
  document.getElementById('sfB').textContent = fmtT(markB);
}
{ const _d = drawSpanBand; drawSpanBand = function(){ _d(); sfUpdate(); }; }   // 띠를 그릴 때(재생 중 매 프레임 포함) 같이
function routeSpanMoved(){ routeCache = null; drawSpanBand(); routeLabel(); markDirty(); }
function routeSetEnd(which, t){
  if(which === 'a') markA = Math.max(0, Math.min(markB - 1, t));
  else markB = Math.min(G.maxT, Math.max(markA + 1, t));
  routeSpanMoved();
}
const sfT = e => { const r = sfTrack.getBoundingClientRect(); return sfLo + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (sfHi - sfLo); };
sfTrack.addEventListener('pointerdown', e => {
  if(!G || e.button !== 0 || markA == null || markB == null) return;
  const h = e.target.closest('.sfh');
  sfDrag = {which: h ? (h.classList.contains('a') ? 'a' : 'b') : 'now'};
  sfTrack.setPointerCapture(e.pointerId); e.preventDefault();
  if(sfDrag.which === 'now') seekTo(sfT(e));
});
sfTrack.addEventListener('pointermove', e => {
  if(!sfDrag) return;
  if(sfDrag.which === 'now') seekTo(sfT(e)); else routeSetEnd(sfDrag.which, sfT(e));
});
const sfUp = () => { if(!sfDrag) return; const w = sfDrag.which; sfDrag = null; if(w !== 'now'){ sfRange(); sfTicks(); drawSpanBand(); routeSync(); } };
sfTrack.addEventListener('pointerup', sfUp); sfTrack.addEventListener('pointercancel', sfUp);
sfEl.querySelectorAll('[data-n]').forEach(b => b.onclick = e => {
  if(markA == null || markB == null) return;
  const [w, d] = b.dataset.n.split(','), step = (e.shiftKey ? 0.25 : 1) * +d;
  routeSetEnd(w, (w === 'a' ? markA : markB) + step); routeSync();
});
document.getElementById('sfPlay').onclick = () => {
  if(markA == null) return;
  seekTo(markA);
  if(!playing) document.getElementById('play').click();
};
/* 타임라인 띠 손잡이 */
{
  let which = null;
  document.querySelectorAll('#spanBand .sbh').forEach(h => h.addEventListener('pointerdown', e => {
    if(e.button !== 0 || markA == null) return;
    which = h.classList.contains('a') ? 'a' : 'b';
    h.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
  }));
  const tAt = x => { const r = tlRows[0].getBoundingClientRect(); return Math.max(0, Math.min(G.maxT, (x - r.left) / r.width * G.maxT)); };
  document.querySelectorAll('#spanBand .sbh').forEach(h => {
    h.addEventListener('pointermove', e => { if(which) routeSetEnd(which, tAt(e.clientX)); });
    const up = e => { if(!which) return; which = null; e.stopPropagation(); routeSync();
      const stop = ev => ev.stopPropagation();   // 놓을 때의 click 이 «그 시각으로 이동» 하지 않게
      window.addEventListener('click', stop, {capture: true, once: true}); setTimeout(() => window.removeEventListener('click', stop, {capture: true}), 0); };
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
}

/* ---- 지도 위 동선에 마우스를 대면 그 시각 표시 — 누르면 그 시각으로 이동, Shift+누르기 = 구간 시작, Ctrl+누르기 = 구간 끝 ---- */
let routeHover = null;
function routeHoverAt(e){
  if(!G || routePick || routeDrag || !routeTrails || routeHeat || markA == null || markB == null) return null;
  const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  let best = null;
  for(const P of routePaths().filter(routeShown)) for(const q of P.pts){
    if(!Array.isArray(q)) continue;
    const s = proj(q[0], q[1]), d = Math.hypot(s[0] * z + ox - mx, s[1] * z + oy - my);
    if(d < 9 && (!best || d < best.d)) best = {d, lab: P.lab, t: q[3], x: q[0], y: q[1]};
  }
  return best;
}
{
  let down = null, raf = 0;
  stage.addEventListener('pointermove', e => {
    if(raf || e.buttons) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const h = routeHoverAt(e);
      if(!!h !== !!routeHover || (h && routeHover && (h.t !== routeHover.t))){ routeHover = h; markDirty(); }
      stage.classList.toggle('over-route', !!h);
    });
  });
  stage.addEventListener('pointerleave', () => { if(routeHover){ routeHover = null; markDirty(); } stage.classList.remove('over-route'); });
  stage.addEventListener('pointerdown', e => { down = routeHover && e.button === 0 ? {x: e.clientX, y: e.clientY, h: routeHover} : null; });
  stage.addEventListener('pointerup', e => {
    if(!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4){ down = null; return; }
    const h = down.h; down = null;
    if(e.shiftKey){ routeSetEnd('a', h.t); routeSync(); setStatus(`구간 시작 ${fmtT(markA)}`); }
    else if(e.ctrlKey || e.metaKey){ routeSetEnd('b', h.t); routeSync(); setStatus(`구간 끝 ${fmtT(markB)}`); }
    else { seekTo(h.t); setStatus(`${fmtT(h.t)} 로 이동 — Shift+누르기: 구간 시작 · Ctrl+누르기: 구간 끝`); }
  });
}
function routeHoverDraw(S, ss){
  const h = routeHover; if(!h || !G.heroes[h.lab]) return;
  const [x, y] = S(h.x, h.y), rgb = routeCol(h.lab);
  ctx.beginPath(); ctx.arc(x, y, 7 * ss, 0, 7); ctx.fillStyle = `rgba(${rgb},.5)`; ctx.fill();
  ctx.lineWidth = 2.5 * ss; ctx.strokeStyle = '#fff'; ctx.stroke();
  const s = `${fmtT(h.t)} · ${h.lab.replace(/^.*\(|\)$/g, '')}`;
  ctx.font = `bold ${Math.round(10 * ss + 3)}px ui-monospace,monospace`; ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(10,14,22,.95)'; ctx.strokeText(s, x + 10 * ss, y - 6 * ss);
  ctx.fillStyle = '#fff'; ctx.fillText(s, x + 10 * ss, y - 6 * ss);
}


/* ---- 재생 위치를 마우스로 끌어 옮기기 (사용자: «이게 핵심») ----
   잡는 곳 두 군데: 금색 재생 헤드(선·마름모, 양옆 10px) · 시간 눈금 줄(00:00 02:00 … 줄 아무 데나 — 누르는 순간 그리로 가고 끄는 대로 따라감).
   트랙(1팀·2팀 줄)을 끄는 것은 예전처럼 구간 정하기. */
{
  let on = null;
  const tAt = x => { const r = tlRows[0].getBoundingClientRect(); return Math.max(0, Math.min(G.maxT, (x - r.left) / r.width * G.maxT)); };
  for(const el of [document.getElementById('tlNow'), document.getElementById('tlAxis')]){
    el.addEventListener('pointerdown', e => {
      if(!G || e.button !== 0) return;
      on = el; el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
      document.body.classList.add('tl-scrub'); seekTo(tAt(e.clientX));
    });
    el.addEventListener('pointermove', e => { if(on === el) seekTo(tAt(e.clientX)); });
    const up = e => { if(on !== el) return; on = null; document.body.classList.remove('tl-scrub'); seekTo(tAt(e.clientX));
      const stop = ev => ev.stopPropagation();
      window.addEventListener('click', stop, {capture: true, once: true}); setTimeout(() => window.removeEventListener('click', stop, {capture: true}), 0); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
}
