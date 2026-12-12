/* ================= 렌더링 =================
   층 구성
     #bgimg  배경 지도 — 원본 SVG 를 그대로 얹는다. 캔버스에 구워 넣으면
             캔버스 해상도가 화질 상한이 되어 확대할수록 뭉개진다.
     #dc     판서 — 지도에 붙어 있어야 하므로 월드 좌표계(#world 안).
     #objs   핀·토큰 — 마찬가지로 월드 좌표계.
     #cv     리플레이 표기(구조물·이벤트·영웅) — #world 밖의 «화면 해상도»
             오버레이다. 확대해도 아이콘이 화면 픽셀 그대로 또렷하다.
   줌·팬은 #world 의 CSS transform 이 처리하고, #cv 는 매 프레임 화면 좌표로 다시 그린다. */
let G = null;
let tCur = 0, playing = false, speed = 4, lastTs = 0;
let bgImg = null, bgAlpha = 0.7, showStruct = true, showHeroIcons = true;
let showBg = true, showOutline = false;   // 배경 그림 · 지형 외곽선(통행 격자의 경계, 건물 발판 포함) — replay.bg / replay.outline
let showConf = true;             // 위치 신뢰도를 흐림·점선 원으로 표시
let showLeaps = true;            // 먼 이동(이동기·귀환·위치 보정)을 화살표로 표시
let showMinion = true, showMerc = true, minionHi = false;   // minionHi: 돌격병 강조(크고 진하게) — 기본은 흐리게   // 돌격병·용병 점 (.hsd 의 mt 가 있을 때)
let showDeaths = false;          // 사망 위치 지도 — 지금까지 죽은 자리 전부 (PlayerDeath 의 실제 좌표)
const DEATH_RECENT = 30;         // 이 초 안에 죽은 것은 진하게 + 얼굴
const LEAP_PRE=1.5, LEAP_POST=2.5;   // 화살표를 이동 몇 초 전부터 띄우고 몇 초 뒤까지 남기나
let cal = null;
const R = 2;                     // 월드 좌표계 기준 배율 (예전 캔버스 배율을 그대로 씀)
/* 캔버스는 CSS 변수를 읽지 못한다. css/style.css 의 토큰과 같은 색을 hex 로 적어 둔다
   (--blue #339fee · --red #e64343 · --gold #d8b260 · --green #4dbc92 · --bg #06101c) */
let HERO_R = 27;                 // 영웅 아이콘 반지름 (화면 CSS px). 하단 슬라이더로 조절

const stage=document.getElementById('stage'), world=document.getElementById('world');
const bgEl=document.getElementById('bgimg');
const cv=document.getElementById('cv'), ctx=cv.getContext('2d');
const dc=document.getElementById('dc'), dctx=dc.getContext('2d');
const objsEl=document.getElementById('objs');
let CW=1600, CH=1350;
let DPR=1, DPR_FORCE=0;          // DPR_FORCE: 그림 복사(shot.js)가 잠깐 정하는 배율

/* 정지 중 불필요한 다시 그리기를 막는 신호. 화면에 영향을 주는 값이
   바뀔 때 markDirty() 를 부르면 다음 프레임에 한 번 그린다. */
let needsDraw = true;
function markDirty(){ needsDraw = true; }

/* 화면에 담는 월드 범위. 리플레이와 분리해 둔다 — 맵만 보는 상태에서도
   투영이 되어야 하고, 리플레이를 나중에 열어도 그림틀이 그대로여야
   먼저 그려둔 판서·핀이 제자리에 남는다. */
let VB = {minX:0, maxX:256, minY:0, maxY:216};
function setViewBounds(b){ VB={...b}; }

function setupCanvas(){
  const aspect=(VB.maxX-VB.minX)/(VB.maxY-VB.minY);
  CW=1800; CH=Math.round(CW/aspect);
  if(CH>2000){ CH=2000; CW=Math.round(CH*aspect); }
  dc.width=CW; dc.height=CH; dc.style.width=CW+'px'; dc.style.height=CH+'px';
  dctx.lineCap='round'; dctx.lineJoin='round';
  world.style.width=CW+'px'; world.style.height=CH+'px';
  placeBg(); resizeOverlay(); replayStrokes();
}
/* 화면 해상도 오버레이 크기 맞추기 (창 크기·패널 접힘·DPI 변화) */
function resizeOverlay(){
  DPR=DPR_FORCE||Math.min(2, window.devicePixelRatio||1);
  const w=Math.max(1,stage.clientWidth), h=Math.max(1,stage.clientHeight);
  const bw=Math.round(w*DPR), bh=Math.round(h*DPR);
  if(cv.width!==bw||cv.height!==bh){ cv.width=bw; cv.height=bh; }
  // 스테이지가 커지면 «다 보이는 배율» 도 커진다. 다시 잡아 주지 않으면
  // 지도가 화면보다 작아진 채로 남는다 (스코어보드를 접었을 때 등).
  if(typeof apply==='function') apply();
  markDirty();
}
/* 패널이 열리고 닫히면 스테이지 크기가 바뀐다. 그때 오버레이 크기를 다시 잡지
   않으면 캔버스가 늘어나 표기가 지도와 어긋난다.
   ResizeObserver 로 관찰하되, 그리기 직전에 한 번 더 확인한다 — 관찰자는 창이
   그려지지 않는 동안 콜백이 오지 않아 크기가 낡은 채로 남는 일이 있다. */
if(typeof ResizeObserver!=='undefined'){
  new ResizeObserver(()=>resizeOverlay()).observe(stage);
}
function ensureOverlaySize(){
  const d=DPR_FORCE||Math.min(2, window.devicePixelRatio||1);
  if(cv.width!==Math.round(stage.clientWidth*d) ||
     cv.height!==Math.round(stage.clientHeight*d)) resizeOverlay();
}
/* 배경 SVG 를 월드 좌표에 맞춰 CSS 로 앉힌다 (캔버스에 굽지 않는다) */
function placeBg(){
  if(!bgImg||!cal||!showBg){ bgEl.style.display='none'; return; }
  const [x1,y1]=proj(cal.L,cal.T), [x2,y2]=proj(cal.R,cal.B);
  bgEl.style.display='block';
  bgEl.style.left=x1+'px'; bgEl.style.top=y1+'px';
  bgEl.style.width=(x2-x1)+'px'; bgEl.style.height=(y2-y1)+'px';
  bgEl.style.opacity=bgAlpha;
}
/* 지형 외곽선 — 통행 격자(WALK)에서 «걸을 수 있는 칸 ↔ 못 가는 칸» 경계를 흰 선으로. 게임 안 길 표시처럼
   낭떠러지·벽·건물 발판 둘레가 다 나온다. 격자가 바뀔 때만 Path2D 로 한 번 만들고(같은 줄의 이웃 변은 한 선으로
   이어 붙인다), 그릴 때는 월드→화면 변환을 setTransform 으로 얹어 선 굵기만 화면 px 로 맞춘다. */
let WALK_EDGE = null, WALK_EDGE_SRC = null, WALK_EDGE_KEY = '';
/* 서 있는 구조물이 막는 칸 — 발판(FOOTPRINTS, tools/build_footprints.py)을 유닛 자리에 찍는다. 부서지면 빠진다 */
function structBlocked(W){
  const blk=new Set(); if(typeof FOOTPRINTS==='undefined' || !G || !G.structures) return blk;
  for(const s of G.structures){ if(s.deathT<=tCur) continue; const f=FOOTPRINTS[s.unit]; if(!f) continue;
    const [x0,y1,rows]=f, bx=Math.round(s.x), by=Math.round(s.y);
    rows.forEach((r,j)=>{ for(let i=0;i<r.length;i++) if(r[i]==='x') blk.add((by+y1-1-j)*W + bx+x0+i); }); }
  return blk;
}
function outlinePath(){
  if(!WALK) return null;
  const key = G && G.structures ? G.structures.filter(s=>s.deathT<=tCur).length + '/' + G.structures.length : '';
  if(WALK_EDGE_SRC === WALK && WALK_EDGE_KEY === key) return WALK_EDGE;
  const {W,H}=WALK, P=new Path2D(), blk=structBlocked(W), w=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&!blk.has(y*W+x)&&walkable(x+.5,y+.5);
  for(let y=0;y<=H;y++){ let x0=-1;            // 가로 변: (x,y-1) 과 (x,y) 사이
    for(let x=0;x<=W;x++){ const e = x<W && w(x,y-1)!==w(x,y);
      if(e&&x0<0) x0=x; else if(!e&&x0>=0){ P.moveTo(x0,y); P.lineTo(x,y); x0=-1; } } }
  for(let x=0;x<=W;x++){ let y0=-1;            // 세로 변: (x-1,y) 와 (x,y) 사이
    for(let y=0;y<=H;y++){ const e = y<H && w(x-1,y)!==w(x,y);
      if(e&&y0<0) y0=y; else if(!e&&y0>=0){ P.moveTo(x,y0); P.lineTo(x,y); y0=-1; } } }
  WALK_EDGE=P; WALK_EDGE_SRC=WALK; WALK_EDGE_KEY=key; return P;
}
function drawOutline(S){
  const P=outlinePath(); if(!P) return;
  const [ex,ey]=S(0,0), [ax]=S(1,0), [,dy]=S(0,1), sx=ax-ex, sy=dy-ey;
  ctx.save(); ctx.setTransform(sx,0,0,sy,ex,ey);
  ctx.lineWidth=Math.max(1,1.2*DPR)/Math.abs(sx); ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineJoin='round';
  ctx.stroke(P); ctx.restore();
}
/* 월드 좌표 -> #world 안의 px */
function proj(x,y){ const B=VB;
  const sx=CW/(B.maxX-B.minX), sy=CH/(B.maxY-B.minY), s=Math.min(sx,sy);
  const ox2=(CW-(B.maxX-B.minX)*s)/2, oy2=(CH-(B.maxY-B.minY)*s)/2;
  return [ox2+(x-B.minX)*s, CH-(oy2+(y-B.minY)*s)]; }

function draw(){
  needsDraw = false;
  ensureOverlaySize();
  ctx.clearRect(0,0,cv.width,cv.height);
  // 리플레이 표기(구조물·이벤트·영웅)는 리플레이 보기에서만 얹는다
  const repView = !!G && (typeof uiMode==='undefined' || uiMode==='replay');
  if(!repView) return;                 // 맵 보기 — 배경(#bgimg)과 판서만 보인다
  // 월드 좌표 -> 오버레이 픽셀. 팬·줌을 여기서 직접 반영한다.
  const zz=(typeof z==='number'&&z>0)?z:1;
  const OX=(typeof ox==='number')?ox:0, OY=(typeof oy==='number')?oy:0;
  const S=(x,y)=>{ const p=proj(x,y); return [(p[0]*zz+OX)*DPR, (p[1]*zz+OY)*DPR]; };
  const ws=zz*DPR;                     // 지도에 붙어 커지는 것 (구조물·그리드·이벤트 링)
  /* 영웅 표시는 화면에서 크기가 일정하다. 다만 전장 전체가 들어오는 «맞춤» 배율에서는
     10명이 뭉치면 지름 54px 초상화가 서로를 덮는다 (실측: 프레임의 57.5% 에서 절반 넘게
     가려짐). 맞춤에서는 55% 로 줄이고, 1.8배 이상 확대하면 원래 크기로 돌아온다. */
  const fz = (typeof fitZ==='function') ? fitZ() : zz;
  const ss = DPR * Math.max(0.55, Math.min(1, zz/(fz*1.8)));
  if(showOutline) drawOutline(S);
  if(showStruct && G.structures){
    for(const s of G.structures){
      const [px,py]=S(s.x,s.y), dead = s.deathT<=tCur;
      const R=2*ws;
      ctx.globalAlpha = dead? .25 : .85;
      if(/Core|King/.test(s.unit)){ ctx.fillStyle='#d8b260';
        ctx.beginPath();ctx.arc(px,py,7*R,0,7);ctx.fill();
        ctx.strokeStyle='#06101c';ctx.lineWidth=2*R;ctx.stroke(); }
      else if(/TownHall/.test(s.unit)){ ctx.fillStyle='#b9a7e0';
        ctx.fillRect(px-5*R,py-5*R,10*R,10*R); }
      else if(/CannonTower/.test(s.unit)){ ctx.fillStyle='#8fa3c8';
        ctx.fillRect(px-2.5*R,py-2.5*R,5*R,5*R); }
      else if(/Moonwell/.test(s.unit)){ ctx.strokeStyle='#4dbc92';ctx.lineWidth=1.5*R;
        ctx.beginPath();ctx.arc(px,py,3.5*R,0,7);ctx.stroke(); }
      else if(/MercCamp/.test(s.unit)){ ctx.fillStyle='#d8b260';
        ctx.save();ctx.translate(px,py);ctx.rotate(Math.PI/4);
        ctx.fillRect(-3*R,-3*R,6*R,6*R);ctx.restore(); }
      else { ctx.fillStyle='rgba(140,155,185,.5)';
        ctx.fillRect(px-1.5*R,py-1.5*R,3*R,3*R); }
      if(dead){ ctx.globalAlpha=.6; ctx.strokeStyle='#e64343'; ctx.lineWidth=1.5*R;
        ctx.beginPath();ctx.moveTo(px-4*R,py-4*R);ctx.lineTo(px+4*R,py+4*R);
        ctx.moveTo(px+4*R,py-4*R);ctx.lineTo(px-4*R,py+4*R);ctx.stroke(); }
      ctx.globalAlpha=1;
    }
  }
  // 그리드
  ctx.strokeStyle='rgba(120,140,190,.07)'; ctx.lineWidth=DPR;
  const B=VB;
  for(let x=Math.ceil(B.minX/20)*20;x<=B.maxX;x+=20){const[a,b]=S(x,B.minY),[c,d]=S(x,B.maxY);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();}
  for(let y=Math.ceil(B.minY/20)*20;y<=B.maxY;y+=20){const[a,b]=S(B.minX,y),[c,d]=S(B.maxX,y);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();}
  // 최근 이벤트 링
  for(const e of G.evs){
    if(e.t>tCur||tCur-e.t>5) continue;
    const x=e.PositionX??e.x, y=e.PositionY??e.y; if(x==null) continue;
    const [px,py]=S(x,y), k=(tCur-e.t)/5;
    ctx.beginPath(); ctx.arc(px,py,(8+k*26)*2*ws,0,7);
    ctx.strokeStyle = CAT(e)==='kill' ? `rgba(255,95,109,${.8*(1-k)})` : `rgba(232,182,76,${.8*(1-k)})`;
    ctx.lineWidth=4*ws; ctx.stroke();
  }
  if(showDeaths) drawDeaths(S, ss);
  if(G.mt && (showMinion||showMerc)) drawMt(S, ws);
  // 먼 이동 화살표 — 영웅 아래에 깐다. 이동 LEAP_PRE 초 전부터 옅게 «미리» 보여 주고,
  // 옮겨 가는 동안 진하게, 도착 뒤 LEAP_POST 초에 걸쳐 사라진다.
  // «위치 보정»(추정이 빗나가 실측이 고친 것)은 실제 이동이 아니므로 점선으로 구분한다.
  leapLabels.length=0;
  if(showLeaps) for(const lab in G.heroes){
    const hh=G.heroes[lab]; if(!hh.leaps||!hh.leaps.length) continue;
    const col = hh.team===0?'#339fee':'#e64343';
    for(const L of hh.leaps){
      if(tCur<L.t0-LEAP_PRE || tCur>L.t1+LEAP_POST) continue;
      const a = tCur<L.t0 ? 0.3+0.5*(1-(L.t0-tCur)/LEAP_PRE)
              : tCur<=L.t1 ? 0.95 : 0.95*(1-(tCur-L.t1)/LEAP_POST);
      drawLeap(S, L, col, a, ss);
    }
  }
  if(typeof drawRouteTrails==='function') drawRouteTrails(S, ss);   // 구간 동선(route.js) — 영웅 아래에
  // 영웅 — 화면상 크기가 늘 일정하도록 ss(=DPR)만 곱한다
  for(const lab in G.heroes){
    const hh=G.heroes[lab], col = hh.team===0?'#339fee':'#e64343';
    for(let k=8;k>=1;k--){
      const p=posAt(hh,tCur-k*0.5); if(!p||p.dead) continue;
      const [px,py]=S(p.x,p.y);
      ctx.beginPath(); ctx.arc(px,py,9*ss,0,7);
      ctx.fillStyle=col+Math.round(18-k*2).toString(16).padStart(2,'0'); ctx.fill();
    }
    const p=posAt(hh,tCur); if(!p) continue;
    const [px,py]=S(p.x,p.y);
    const img = showHeroIcons && hh.img && hh.img.complete && hh.img.naturalWidth ? hh.img : null;
    /* 신뢰도 — 재구성이 완벽할 수 없으므로 «확실한 곳»과 «짐작»을 구분해 준다.
       실측 앵커에서 멀수록 흐려지고, 둘레에 불확실 반경을 옅게 그린다.
       (홀드아웃에서 앵커 공백이 길수록 오차가 커지는 것을 그대로 옮긴 것) */
    const conf = showConf && p.conf!=null ? p.conf : 1;
    if(showConf && conf<0.85 && !p.dead){
      const r0 = HERO_R*ss, rr = r0 + (1-conf)*46*ss;
      ctx.beginPath(); ctx.arc(px,py,rr,0,7);
      ctx.strokeStyle = col + Math.round(28*(1-conf)+10).toString(16).padStart(2,'0');
      ctx.lineWidth = 2*ss; ctx.setLineDash([4*ss,4*ss]); ctx.stroke(); ctx.setLineDash([]);
    }
    // 사망 중에는 죽은 자리에 초상화를 «회색으로» 남긴다 (부활하면 원래 색으로 돌아온다)
    if(p.dead) ctx.globalAlpha=0.45;
    else if(showConf) ctx.globalAlpha=0.45+0.55*conf;
    if(img){
      // 미니맵 아이콘: 팀색 테두리 원 안에 초상화
      const r = HERO_R*ss;
      ctx.save();
      ctx.beginPath(); ctx.arc(px,py,r,0,7); ctx.clip();
      if(p.dead) ctx.filter='grayscale(1) brightness(.75)';
      ctx.drawImage(img, px-r, py-r, r*2, r*2);
      ctx.restore();
      ctx.beginPath(); ctx.arc(px,py,r,0,7);
      ctx.lineWidth=6.6*ss; ctx.strokeStyle=p.dead?'#93a0ae':col; ctx.stroke();
      ctx.beginPath(); ctx.arc(px,py,r+3.3*ss,0,7);
      ctx.lineWidth=3*ss; ctx.strokeStyle='rgba(10,14,22,.9)'; ctx.stroke();
    }else{
      ctx.beginPath(); ctx.arc(px,py,HERO_R*0.67*ss,0,7);
      ctx.fillStyle=p.dead?'#5a6577':col; ctx.fill();
      ctx.lineWidth=6*ss; ctx.strokeStyle='rgba(10,14,22,.9)'; ctx.stroke();
    }
    if(!p.dead && (hh.vit || hh.quest) && typeof drawVitals==='function') drawVitals(hh, px, py, (img?HERO_R:HERO_R*0.67)*ss, ss);   // 체력 막대(route.js)
    if(p.dead){
      // 죽었다는 것이 한눈에 보이게 회색 테두리 위에 옅은 ✕ 를 겹친다
      const r=(img?HERO_R:HERO_R*0.67)*ss;
      ctx.strokeStyle='rgba(230,236,245,.75)'; ctx.lineWidth=2.4*ss;
      ctx.beginPath();
      ctx.moveTo(px-r*.55,py-r*.55); ctx.lineTo(px+r*.55,py+r*.55);
      ctx.moveTo(px+r*.55,py-r*.55); ctx.lineTo(px-r*.55,py+r*.55);
      ctx.stroke();
      ctx.globalAlpha=1;
    }
  }
  if(typeof drawVitalsTop==='function') drawVitalsTop();   // 군중 제어 글자 — 모든 영웅 위에(route.js)
}
/* 사망 위치 지도 — 게임이 PlayerDeath 에 남긴 좌표(PositionX/Y)를 그대로 찍는다. 추정이 아니다.
   죽은 영웅의 팀색 ✕. 오래된 것은 옅게, 최근 DEATH_RECENT 초 것은 진하게 + 회색 얼굴을 곁들인다. */
function drawDeaths(S, ss){
  for(const e of G.evs){
    if(e.e!=='PlayerDeath' || e.t>tCur) continue;
    const x=e.PositionX, y=e.PositionY; if(x==null||y==null) continue;
    const hh=G.heroes[e.player]; const col=(hh&&hh.team===1)?'#e64343':'#339fee';
    const recent = tCur-e.t <= DEATH_RECENT;
    const [px,py]=S(x,y), r=(recent?13:9)*ss;
    ctx.save();
    ctx.globalAlpha = recent ? 0.95 : 0.55;
    if(recent && hh && hh.img && hh.img.complete && hh.img.naturalWidth){
      const rr=r*1.25, cx=px+r*1.6, cy=py-r*1.6;
      ctx.save(); ctx.beginPath(); ctx.arc(cx,cy,rr,0,7); ctx.clip();
      ctx.filter='grayscale(1) brightness(.8)'; ctx.drawImage(hh.img,cx-rr,cy-rr,rr*2,rr*2); ctx.restore();
      ctx.beginPath(); ctx.arc(cx,cy,rr,0,7); ctx.lineWidth=2*ss; ctx.strokeStyle=col; ctx.stroke();
    }
    ctx.lineCap='round';
    for(const [c,w] of [['rgba(10,14,22,.9)',5.5*ss],[col,3*ss]]){
      ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath();
      ctx.moveTo(px-r,py-r); ctx.lineTo(px+r,py+r); ctx.moveTo(px+r,py-r); ctx.lineTo(px-r,py+r); ctx.stroke();
    }
    ctx.restore();
  }
}
// 같은 프레임에 이미 놓인 딱지 자리 — 동시에 일어난 이동끼리 딱지가 포개지지 않게 아래로 비킨다
const leapLabels=[];
function drawLeap(S, L, col, a, ss){
  const [x0,y0]=S(L.x0,L.y0), [x1,y1]=S(L.x1,L.y1);
  const dx=x1-x0, dy=y1-y0, d=Math.hypot(dx,dy); if(d<4*DPR) return;
  const ux=dx/d, uy=dy/d, hl=Math.min(d*0.4, 16*DPR), hw=hl*0.6;
  const ex=x1-ux*hl, ey=y1-uy*hl;                 // 화살촉이 시작되는 곳
  ctx.save();
  ctx.globalAlpha=Math.max(0,Math.min(1,a));
  ctx.lineCap='round';
  const dash = L.kind==='위치 보정' ? [7*DPR,6*DPR] : [];
  // 어두운 테두리 → 팀색 순으로 두 번 그어 어느 배경에서도 보이게
  for(const [c,w] of [['rgba(10,14,22,.85)',6*DPR],[col,3*DPR]]){
    ctx.setLineDash(dash); ctx.strokeStyle=c; ctx.lineWidth=w;
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(ex,ey); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1,y1);
    ctx.lineTo(ex-uy*hw, ey+ux*hw); ctx.lineTo(ex+uy*hw, ey-ux*hw); ctx.closePath();
    ctx.fillStyle=c; if(c===col) ctx.fill(); else { ctx.lineWidth=w*0.6; ctx.lineJoin='round'; ctx.stroke(); }
  }
  // 출발점 고리
  ctx.beginPath(); ctx.arc(x0,y0,4*DPR,0,7); ctx.fillStyle=col; ctx.fill();
  // 가운데 딱지: «귀환 62타일»
  const txt=`${L.kind} ${Math.round(L.d)}타일`;
  ctx.font=`600 ${11*DPR}px system-ui, sans-serif`;
  const tw=ctx.measureText(txt).width, px=(x0+x1)/2, hw2=tw/2+6*DPR, lh=20*DPR;
  let py=(y0+y1)/2;
  for(let tries=0; tries<6 && leapLabels.some(r=>Math.abs(r[0]-px)<r[2]+hw2 && Math.abs(r[1]-py)<lh); tries++) py+=lh;
  leapLabels.push([px,py,hw2]);
  ctx.fillStyle='rgba(10,14,22,.85)';
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px-tw/2-6*DPR, py-9*DPR, tw+12*DPR, 18*DPR, 9*DPR)
                                 : ctx.rect(px-tw/2-6*DPR, py-9*DPR, tw+12*DPR, 18*DPR);
  ctx.fill();
  ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(txt, px, py+0.5*DPR);
  ctx.restore();
}

/* 돌격병·용병 점: 편 색(파랑·빨강, 중립 용병은 금색), 크기는 지도에 붙는다(확대하면 커짐).
   근접 = 채운 원, 원거리 = 작은 원, 마법사 = 마름모, 투석기 = 네모, 용병 = 금테 원. */
function drawMt(S, ws){
  const r=Math.max(2.2*DPR, 1.1*ws);
  const col=s=>s===0?'#339fee':s===1?'#e64343':'#d8b260';
  ctx.lineWidth=Math.max(1, .35*ws);
  for(const u of G.mt){
    if(u.merc ? !showMerc : !showMinion) continue;
    const p=mtAt(u, tCur); if(!p) continue;
    const [x,y]=S(p[0],p[1]);
    ctx.fillStyle=col(u.side); ctx.strokeStyle='#06101c';
    ctx.beginPath();
    if(u.merc){ ctx.arc(x,y,r*1.5,0,7); ctx.fill(); ctx.strokeStyle='#d8b260'; ctx.stroke(); continue; }
    // 흐리게(기본): 작고 옅게, 테두리 없이 — 영웅을 가리지 않게. 강조: 크고 진하게 + 테두리
    const q=minionHi ? r*1.6 : r*.6;
    if(u.k===3){ ctx.rect(x-q*1.3,y-q*1.3,q*2.6,q*2.6); }
    else if(u.k===2){ ctx.moveTo(x,y-q*1.4); ctx.lineTo(x+q*1.4,y); ctx.lineTo(x,y+q*1.4); ctx.lineTo(x-q*1.4,y); ctx.closePath(); }
    else ctx.arc(x,y,u.k===1?q*.85:q,0,7);
    if(minionHi){ ctx.fill(); ctx.stroke(); }
    else { ctx.globalAlpha=.45; ctx.fill(); ctx.globalAlpha=1; }
  }
}
