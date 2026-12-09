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
  if(routeOn) routeToggle(false);
}
function routeLoad(){
  if(!routeHsd) return;
  routeReady = false;
  if(!routeFrame.dataset.loaded){            // 처음: 패널 페이지를 띄우고, 다 뜨면(onload) 다시 여기로
    routeFrame.dataset.loaded = '1';
    routeFrame.src = '../donut/?embed=1';
    return;
  }
  const w = routeFrame.contentWindow;
  if(w) w.postMessage({donut: 'open', buf: routeHsd.buf.slice(0)}, location.origin);
}
routeFrame.onload = () => { if(routeHsd && routeFrame.dataset.loaded) routeLoad(); };

function routeToggle(on){
  routeOn = on == null ? !routeOn : on;
  document.body.classList.toggle('route-on', routeOn);
  routeBtn.classList.toggle('on', routeOn);
  if(routeOn && !routeReady) routeLoad();
  if(routeOn && !routeTrails){ routeTrails = true; document.getElementById('routeTgl').checked = true; markDirty(); }
  window.dispatchEvent(new Event('resize'));         // 지도 칸 폭이 바뀌었다 — 맞춤·오버레이 다시
  requestAnimationFrame(drawSpanBand);
}
routeBtn.onclick = () => routeToggle();
document.getElementById('routeClose').onclick = () => routeToggle(false);
document.getElementById('routeAll').onclick = () => { clearMarks(); };

/* 이쪽 구간 → 패널 */
function routeSync(){
  routeLabel();
  if(!routeOn || !routeReady) return;
  const r = markA != null && markB != null && markB - markA >= 1 ? [markA, markB] : null;
  routeFrame.contentWindow.postMessage({donut: 'range', r}, location.origin);
}
function routeLabel(){
  routeTitle.textContent = markA != null && markB != null
    ? `${fmtT(markA)} ~ ${fmtT(markB)} (${Math.round(markB - markA)}초)` : '경기 전체';
}
/* 패널 구간 → 이쪽 (패널의 [범위] 시간·타임라인 끌기). undefined = 레벨·팀별 범위라 시각으로 못 찍음 */
window.addEventListener('message', e => {
  const m = e.data;
  if(e.origin !== location.origin || e.source !== routeFrame.contentWindow || !m || !m.donut) return;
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
    if(!G || e.button !== 0 || e.target.closest('button,a,input')) return;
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
   매 프레임 다시 계산하지 않게 월드 좌표를 구간별로 들고 있다. */
let routeCache = null;
const ROUTE_DT = 0.25, ROUTE_JUMP = 9;      // 0.25초에 9 칸 넘게 = 걸어서는 못 가는 이동
function routePaths(){
  const key = markA + '|' + markB;
  if(routeCache && routeCache.key === key && routeCache.G === G) return routeCache.paths;
  const n = Math.min(2400, Math.ceil((markB - markA) / ROUTE_DT)), dt = (markB - markA) / n;
  const paths = [];
  for(const lab in G.heroes){
    const hh = G.heroes[lab], pts = [];
    for(let i = 0; i <= n; i++){
      const p = posAt(hh, markA + i * dt);
      pts.push(p && !p.dead ? [p.x, p.y, i / n] : null);
    }
    paths.push({team: hh.team, pts});
  }
  routeCache = {key, G, paths};
  return paths;
}
function drawRouteTrails(S, ss){
  if(!routeTrails || markA == null || markB == null || markB - markA < 1) return;
  const BANDS = 6;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for(const P of routePaths()){
    const rgb = P.team === 0 ? '51,159,238' : '230,67,67';
    // 뒤로 갈수록 진하게: 6 단계로 나눠 단계마다 한 번에 그린다
    for(let k = 0; k < BANDS; k++){
      ctx.beginPath();
      let prev = null, any = false;
      for(const q of P.pts){
        if(!q){ prev = null; continue; }
        const band = Math.min(BANDS - 1, Math.floor(q[2] * BANDS));
        if(prev && band === k && Math.hypot(q[0] - prev[0], q[1] - prev[1]) <= ROUTE_JUMP){
          const a = S(prev[0], prev[1]), b = S(q[0], q[1]);
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); any = true;
        }
        prev = q;
      }
      if(!any) continue;
      ctx.strokeStyle = 'rgba(10,14,22,.55)'; ctx.lineWidth = 6.5 * ss; ctx.stroke();
      ctx.strokeStyle = `rgba(${rgb},${0.3 + 0.65 * (k + 1) / BANDS})`; ctx.lineWidth = 3.4 * ss; ctx.stroke();
    }
    const first = P.pts.find(q => q), last = [...P.pts].reverse().find(q => q);
    if(first){ const [x, y] = S(first[0], first[1]);
      ctx.beginPath(); ctx.arc(x, y, 6 * ss, 0, 7);
      ctx.lineWidth = 3 * ss; ctx.strokeStyle = `rgba(${rgb},.9)`; ctx.fillStyle = 'rgba(10,14,22,.85)'; ctx.fill(); ctx.stroke(); }
    if(last){ const [x, y] = S(last[0], last[1]);
      ctx.beginPath(); ctx.arc(x, y, 7 * ss, 0, 7);
      ctx.fillStyle = `rgb(${rgb})`; ctx.fill(); ctx.lineWidth = 2.5 * ss; ctx.strokeStyle = 'rgba(10,14,22,.9)'; ctx.stroke(); }
  }
  ctx.restore();
}
document.getElementById('routeTgl').onchange = e => { routeTrails = e.target.checked; markDirty(); };
