/* ================= 재생 엔진 (순수 로직) =================
   리플레이 JSON -> 재생 가능한 형태(G)로 가공한다. DOM 을 만지지 않는다. */

function teamOf(playerLabel, players){
  for(const k in players){ const p=players[k];
    if(playerLabel === p.name + "(" + p.hero + ")" || playerLabel === p.name) return p.team; }
  return 0;
}

function prepare(raw){
  const players = raw.players;
  const label = {}; for(const k in players){ label[players[k].name] = players[k].name+"("+players[k].hero+")"; }
  const heroes = {};
  for(const lab in (raw.hero_position_tracks||{})){
    heroes[lab] = { team: teamOf(lab, players), pts: raw.hero_position_tracks[lab].map(p=>({t:p[0],x:p[1],y:p[2],src:p[3]})) };
  }
  for(const nm in (raw.movement_commands||{})){
    // 새 추출기는 트랙과 같은 «이름(영웅)» 라벨로 준다. 옛 JSON 은 «이름»뿐이라
    // 그때만 label 표로 옮긴다 (동명이인이면 옛 형식에서는 어차피 구분이 안 된다).
    const lab = heroes[nm] ? nm : (label[nm] || nm);
    if(!heroes[lab]) heroes[lab] = {team: teamOf(lab,players), pts:[]};
    // 4번째 칸 "u" = 유닛을 찍은 우클릭(적 공격·아군 따라가기) → 그 유닛 근처에서 멈춘다
    for(const p of raw.movement_commands[nm]) heroes[lab].pts.push({t:p[0],x:p[1],y:p[2],src:'m',u:p[3]==='u'});
  }
  // 어택무브(A + 클릭) — «스킬»로 분류되지만 실제로는 거기까지 걸어가는 명령이다.
  // 실측: 8경기에서 10,014건이 나와 목적지 정보가 16% 늘어난다.
  for(const nm in (raw.attack_moves||{})){
    const lab = heroes[nm] ? nm : (label[nm] || nm);
    if(!heroes[lab]) continue;
    for(const p of raw.attack_moves[nm]) heroes[lab].pts.push({t:p[0],x:p[1],y:p[2],src:'m',u:p[3]==='u',am:true});
  }
  // 스킬 조준점 — 이동 목적지가 아니라 «그때 사거리 안에 있었다»는 약한 단서
  for(const nm in (raw.ability_aims||{})){
    const lab = heroes[nm] ? nm : (label[nm] || nm);
    if(!heroes[lab]) continue;
    for(const p of raw.ability_aims[nm]) heroes[lab].pts.push({t:p[0],x:p[1],y:p[2],src:'a',link:p[3]});
  }
  // 귀환석 — HEARTH_T 초 채널을 다른 명령(이동·조준)이 끊지 않았으면 «본진으로 순간이동».
  // 기존 이동기 표식(src 'j')으로 넣는다. 귀환한 영웅은 싸우지 않으니 전투 스냅샷이
  // 한참 안 오고, 그동안 영웅이 전선에 서 있다가 다음 스냅샷에 순간이동하던 자리다.
  // 홀드아웃(표본 8판): 평균 4.22 -> 3.88 (−8%). 채널 시간은 5.5·6.5·7 보다 6 이 가장 좋다.
  for(const nm in (raw.hearths||{})){
    const lab = heroes[nm] ? nm : (label[nm] || nm);
    if(!heroes[lab]) continue;
    const h=heroes[lab];
    const home=((raw.hero_position_tracks||{})[lab]||[]).find(p=>p[3]==='s');
    if(!home) continue;
    const acts=h.pts.filter(p=>p.src==='m'||p.src==='a').map(p=>p.t).sort((a,b)=>a-b);
    for(const t of raw.hearths[nm]){
      const cut=acts.find(a=>a>t+0.3 && a<=t+HEARTH_T);   // 0.3초 안의 명령은 누르는 김에 나온 것
      if(cut===undefined) h.pts.push({t:t+HEARTH_T, x:home[1], y:home[2], src:'j', hz:true});
    }
  }
  // 카메라 중심(src 'v') — 위치를 당기는 데는 안 쓴다(효과 −0.6%, 잡음 수준).
  // «부활 직후 순간이동» 판정에서 «선수도 거기를 보고 있었나» 확인용으로만 쓴다.
  for(const nm in (raw.camera||{})){
    const lab = heroes[nm] ? nm : (label[nm] || nm);
    if(!heroes[lab]) continue;
    for(const p of raw.camera[nm]) heroes[lab].pts.push({t:p[0],x:p[1],y:p[2],src:'v'});
  }
  let maxT = 0, minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  for(const lab in heroes){
    heroes[lab].pts.sort((a,b)=>a.t-b.t);
    for(const p of heroes[lab].pts){ if(p.src==='v') continue;   // 카메라는 맵 범위 계산에서 뺀다
      maxT=Math.max(maxT,p.t);
      minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y); }
  }
  const evs = (raw.timeline||[]).filter(e=>!/^EndOfGame|^PlayerSpawned$/.test(e.e));
  for(const e of evs) maxT = Math.max(maxT, e.t);
  if(raw.end_t) maxT = Math.max(maxT, raw.end_t);   // .hsd 재생 자료(rv): 뺀 이동 명령이 정하던 끝
  const structures = (raw.structures||[]).map(s=>({...s, deathT:Infinity}));
  for(const e of evs){
    if(e.e!=='structure_died') continue;
    let best=null,bd=9;
    for(const s of structures){ const d=Math.hypot(s.x-e.x,s.y-e.y);
      if(d<bd && s.deathT===Infinity){bd=d;best=s;} }
    if(best) best.deathT=e.t;
  }
  // 선수별 총 경험치 (경기 종료 시점 기록)
  const xpEnd={};
  for(const e of (raw.timeline||[])) if(e.e==='EndOfGameXPBreakdown' && e.player)
    xpEnd[e.player]=(e.MinionXP||0)+(e.CreepXP||0)+(e.StructureXP||0)+(e.HeroXP||0)+(e.TrickleXP||0);
  const out = { players, heroes, evs, maxT, structures, teamXp: raw.team_xp||[],
    raw,                        // 구간 통계가 원본의 막타·구슬 목록을 그대로 쓴다
    apm: raw.apm||{}, xpEnd,
    bounds:{minX:minX-6,maxX:maxX+6,minY:minY-6,maxY:maxY+6} };
  for(const lab in heroes){
    const h = heroes[lab];
    h.path = smoothPath(buildPath(h.pts, maxT), h.pts, maxT);
    h.conf = buildConf(h.path, h.pts);     // 프레임별 «얼마나 믿을 수 있나» 0~1
    h.leaps = findLeaps(h.path, h.pts);    // 걸어서는 못 가는 «먼 이동» — 화면에 화살표로
    h.heroName = (lab.match(/\((.+)\)$/)||[])[1] || lab;   // 라벨 "이름(영웅)" -> 영웅
  }
  return out;
}

/* 이동 재구성. 근거의 세기 순으로 층을 쌓는다.
     1) 위치 스냅샷(s/c/r/d) — 게임이 남긴 «사실». 무조건 최우선.
     2) 이동 명령(m) — 유저가 찍은 곳. 그쪽으로 최대 이속으로 간다.
     3) 스킬 조준점(a) — 그 순간 시전자가 조준점 사거리 안에 있었다는 «약한 사실».
        멀리 벗어나 있으면 사거리 안으로 당긴다 (표본 8경기에서 평균 오차 -19.8%).
     4) 지형 — 못 가는 칸은 통과하지 못하고, 벽 건너편을 찍으면 길찾기로 돌아간다.
   원본 스냅샷이 15초 간격이라 그 사이는 어차피 추정이다. 여기서 촘촘한 격자로
   한 번 풀어 두고 posAt 에서 다시 보간하면 60fps 로 이어져 보인다. */
/* SPEED: 걷기(약 4.8)와 탈것(약 6.3) 사이의 «평균 이속». 탈것을 따로 흉내 내 보았지만
   (탈것 기술 111 시전 + 1초 → ×1.15~1.5, 조준·피격 시 내림) 고정 6.0 보다 나은 조합이 없었다.
   홀드아웃(표본 8판·끌기 이동 포함, 귀환 반영 전): 4.8 → 4.91 · 5.0 → 4.68 · 5.5 → 4.34 · 6.0 → 4.22
   귀환 반영 후: 6.0 → 3.88 · 6.5 → 3.92 · 7.0 → 4.02 */
const PDT=0.1, SPEED=6.0, SNAP_DIST=10;
const HEARTH_T=6;         // 귀환석 채널 시간(초)
/* 멈춤 거리 — 목적지에 «이만큼 남으면» 선다. 추정이 목적지에 먼저 닿고 실제는 아직
   못 간 경우가 남은 오차의 23% 였다.
     STOP_U: 유닛을 찍은 우클릭·어택무브 — 사거리에서 멈춘다(근접·원거리 평균).
             영웅별 공격 사거리(+2)로 나눠 보았지만 고정값보다 1.4% 나을 뿐이라 단순하게 둔다.
     STOP_A: 땅을 찍은 어택무브 — 가는 길에 적이 사거리에 들면 선다.
     STOP_M: 그냥 이동 — 우클릭을 끌면 목적지가 영웅보다 앞서 나간다.
   홀드아웃(표본 8판): 멈춤 없음 3.84 → STOP_U 6 3.53 → +STOP_A 5 3.40 → +STOP_M 2 3.26.
   표본을 반으로 나눠 한쪽에서 고른 값을 다른 쪽에 써도 같은 만큼 좋아졌다(과적합 아님). */
const STOP_U=6, STOP_A=5, STOP_M=2;
/* 부활 직후 순간이동 — 머키는 알에서 되살아나는데 부활 좌표는 본진으로 찍힌다.
   부활 뒤 REV_W 초 안에 클릭 CL_N 개가 CL_W 초 사이에 반경 CL_SP 안에 몰려 있고,
   카메라도 거기(CAM_OK 안)를 보는데 추정 위치가 TP_R 넘게 떨어져 있으면 그리로 옮긴다.
   카메라 확인이 없으면 «본진에서 먼 곳을 찍고 걸어가는» 평범한 출발을 순간이동으로
   오인했다(켈투자드 3.9 → 11.0 등). 카메라를 붙이면 오탐 0, 머키 60.9 → 0.9.
   부활 시각 제한 없이 아무 때나 쓰면 «카메라를 먼저 보내 놓고 멀리 가는» 경우가 걸려 손해였다. */
const TP_R=25, CL_W=1.5, CL_N=3, CL_SP=8, CAM_OK=12, REV_W=5;
// 전투 스냅샷 보정 비율(스텝당). 한 번에 60% 를 당기면 그 프레임만 툭 튀므로
// 여러 스텝에 나눠 수렴시킨다. 0.25 면 스냅샷 간격(약 1초=10스텝)에 대부분 따라잡는다.
const CORR=0.25;
const AIM_R=7;            // 스킬 조준점 앵커의 사거리 (월드 유닛)
const F=Float32Array, U=Uint8Array;

function buildPath(pts, maxT){
  const n=Math.floor((maxT+PDT)/PDT)+1;
  const xs=new F(n), ys=new F(n), fl=new U(n);   // fl: 0=없음 1=살아있음 2=사망
  let cx=0, cy=0, has=false, tx=0, ty=0, hasT=false, dead=false, i=0;
  let sx=0, sy=0, hasS=false, sAge=0;            // 수렴 중인 전투 스냅샷 목표
  let route=null, ri=0;                          // 길찾기 경로와 진행 위치
  let lastFix=-1;                                // 마지막으로 실측 좌표를 적용한 시각
  // 첫 점이 한참 뒤에 있는 리플레이(난투 등)는 그 전 구간이 통째로 비어
  // 영웅이 안 그려졌다. 첫 위치를 시작부터 깔아 둔다.
  const first=pts.find(p=>p.src!=='m'&&p.src!=='a'&&p.src!=='j'&&p.src!=='v');
  if(first){ cx=first.x; cy=first.y; has=true; }
  let tStop=0;                                   // 지금 목적지의 멈춤 거리
  const setTarget=(x,y,r)=>{ tx=x; ty=y; hasT=true; route=null; ri=0; tStop=r||0; };
  const recent=[]; let cam=null, lastRev=-1e9;   // 부활 직후 순간이동 판정용
  for(let k=0;k<n;k++){
    const t=k*PDT;
    while(i<pts.length && pts[i].t<=t){
      const p=pts[i++];
      if(p.src==='v'){ cam=p; continue; }
      // 새 이동 명령이 오면 스냅샷 수렴은 끝낸다 — 둘이 맞서면 교착에 빠진다(아래 참고)
      if(p.src==='m'){
        setTarget(p.x,p.y, p.u?STOP_U:(p.am?STOP_A:STOP_M)); hasS=false;
        recent.push(p); while(recent.length && recent[0].t<p.t-CL_W) recent.shift();
        if(has && !dead && p.t-lastRev<=REV_W && recent.length>=CL_N && cam && p.t-cam.t<=1.5){
          let mx=0,my=0; for(const q of recent){ mx+=q.x; my+=q.y; }
          mx/=recent.length; my/=recent.length;
          let sp=0; for(const q of recent) sp=Math.max(sp, Math.hypot(q.x-mx,q.y-my));
          if(sp<=CL_SP && Math.hypot(cam.x-mx,cam.y-my)<=CAM_OK && Math.hypot(mx-cx,my-cy)>TP_R){
            const w=(typeof nearestWalkable==='function' && nearestWalkable(recent[0].x,recent[0].y,6))
                    || [recent[0].x,recent[0].y];
            cx=w[0]; cy=w[1]; route=null;
          }
        }
      }
      else if(p.src==='j'){                      // 이동기(도약·돌진·점멸) — 바로 옮긴다
        if(has && !dead){ cx=p.x; cy=p.y; hasT=false; hasS=false; route=null; }
      }
      else if(p.src==='a'){                      // 스킬 조준점 — 사거리 밖이면 당긴다
        // 같은 초에 실측 스냅샷이 있었으면 그쪽이 사실이므로 건드리지 않는다
        if(has && !dead && p.t!==lastFix){
          const dx=p.x-cx, dy=p.y-cy, d=Math.hypot(dx,dy);
          if(d>AIM_R){
            const f=(d-AIM_R)/d, nx=cx+dx*f, ny=cy+dy*f;
            // 앵커도 지형을 뚫으면 안 된다 — 막혀 있으면 당기지 않는다
            if(canGo(cx,cy,nx,ny)){ cx=nx; cy=ny; route=null; }
          }
        }
      }
      else if(p.src==='s'||p.src==='r'){ cx=p.x; cy=p.y; has=true; dead=false; hasT=false; hasS=false; route=null; lastFix=p.t;
        if(p.src==='r'){ lastRev=p.t; recent.length=0; } }
      else if(p.src==='d'){ cx=p.x; cy=p.y; has=true; dead=true; hasT=false; hasS=false; route=null; lastFix=p.t; }
      else if(p.src==='c'){
        if(!has){ cx=p.x; cy=p.y; has=true; hasS=false; }
        else if(Math.hypot(p.x-cx,p.y-cy)>SNAP_DIST){ cx=p.x; cy=p.y; hasS=false; route=null; }
        else { sx=p.x; sy=p.y; hasS=true; sAge=0; }   // 가까우면 부드럽게 끌어당긴다
        dead=false;
      }
    }
    if(has && !dead){
      if(hasS){                                  // 스냅샷 쪽으로 조금씩 수렴
        cx+=(sx-cx)*CORR; cy+=(sy-cy)*CORR;
        if(Math.hypot(sx-cx,sy-cy)<0.05){ cx=sx; cy=sy; hasS=false; }
        // 당기는 힘(CORR*거리)과 미는 힘(SPEED*PDT)이 정확히 맞서면 거리 0.55/0.25=2.2
        // 에서 영영 안 풀린다 — 영웅이 제자리에 못박혔다가 다음 스냅샷에 순간이동했다.
        // 15스텝(1.5초)이면 수렴은 이미 98.7% 끝났으므로 여기서 끊는다.
        // 위치는 건드리지 않는다 (스냅시키면 그 자체가 순간이동이 된다).
        else if(++sAge>=15) hasS=false;
      }
      if(hasT && tStop>0 && Math.hypot(tx-cx,ty-cy)<=tStop){ hasT=false; route=null; }   // 멈춤 거리 안
      if(hasT){
        // 목적지가 벽 건너편이면 한 번만 길을 찾아 두고 그 경로를 따라간다
        if(!route && typeof findPath==='function' && !clearLine(cx,cy,tx,ty)){
          route=findPath(cx,cy,tx,ty) || false; ri=0;
        }
        // 막혔다고 명령을 곧장 버리지 않는다 — 그 자리에서 길을 다시 찾아 본다.
        // (retry 가 step 을 줄이지 않는 continue 를 2회로 묶어 무한루프를 막는다)
        let step=SPEED*PDT, retry=2;
        while(step>1e-6){
          const wp = (route && ri<route.length) ? route[ri] : [tx,ty];
          const dx=wp[0]-cx, dy=wp[1]-cy, d=Math.hypot(dx,dy);
          if(d<=step){
            if(canGo(cx,cy,wp[0],wp[1])){ cx=wp[0]; cy=wp[1]; }
            else if(retry-- > 0 && (route=repathFrom(cx,cy,tx,ty))){ ri=0; continue; }
            else { hasT=false; route=null; break; }
            step-=d;
            if(route && ri<route.length){ ri++; if(ri>=route.length){ route=null; hasT=false; break; } }
            else { hasT=false; break; }          // 목적지 도착
          }else{
            const nx=cx+dx/d*step, ny=cy+dy/d*step;
            if(canGo(cx,cy,nx,ny)){ cx=nx; cy=ny; }
            else if(retry-- > 0 && (route=repathFrom(cx,cy,tx,ty))){ ri=0; continue; }
            else { hasT=false; route=null; }
            break;
          }
        }
      }
    }
    xs[k]=cx; ys[k]=cy; fl[k]=has? (dead?2:1) : 0;
  }
  return {n,xs,ys,fl};
}

/* ── 앞뒤로 두 번 돌려 섞기 (Forward-Backward) ──────────────────────
   앞으로만 도는 시뮬은 «다음 스냅샷이 온다»는 것을 모른다. 목적지로 걸어가다가
   스냅샷을 만나야 비로소 끌려가므로 스냅샷 «직전» 구간이 늘 뒤처진다.
   시간을 뒤집어 한 번 더 돌리면 그 구간은 앵커에서 «출발»하므로 정확하다.

   다만 역방향에는 이동 명령을 넣을 수 없다 (목적지는 시간을 뒤집으면 뜻이
   달라진다). 그래서 앵커에서 멀어지면 역방향은 «다음 앵커에 서 있다»가 되어
   쓸모가 없다 — 실측으로 앵커 사이 위치에 따라 섞었더니 짧은 공백은 −45% 좋아진
   대신 긴 공백이 3배 나빠졌다. 다음 앵커까지 FB_TAU 초 안에서만 믿는다.
   실측 결과: 평균 5.29 -> 5.11 (−3.4%), p95 14.61 -> 13.25 (−9.3%). */
const FB_TAU = 6.0;
function smoothPath(P, pts, maxT){
  const n=P.n, xs=P.xs, ys=P.ys, fl=P.fl;
  // 부활(r)은 앵커로 쓰지 않는다 — 순간이동이라 «거기서 되짚는다»가 성립하지 않는다
  const hardT=[];
  for(const p of pts) if(p.src==='c'||p.src==='s'||p.src==='d') hardT.push(p.t);
  hardT.sort((a,b)=>a-b);
  if(hardT.length<2) return P;
  // 시간을 뒤집은 앵커만으로 한 번 더 (명령·조준점 없이)
  const rev=[];
  // 이동기·귀환(j)도 뺀다 — 시간을 뒤집으면 «어디서 왔나»가 아니라 «어디로 갔나»가 되어 뜻이 없다
  for(const p of pts) if(p.src!=='m'&&p.src!=='a'&&p.src!=='j'&&p.src!=='v') rev.push({t:maxT-p.t,x:p.x,y:p.y,src:p.src});
  rev.sort((a,b)=>a.t-b.t);
  const B=buildPath(rev, maxT);
  let hi=0;
  for(let k=0;k<n;k++){
    if(fl[k]!==1) continue;
    const kb=n-1-k;
    if(kb<0||kb>=B.n||B.fl[kb]!==1) continue;
    const t=k*PDT;
    while(hi<hardT.length && hardT[hi]<t) hi++;
    if(hi>=hardT.length) break;
    const w = 1 - (hardT[hi]-t)/FB_TAU;
    if(w<=0) continue;
    xs[k]=xs[k]*(1-w)+B.xs[kb]*w;
    ys[k]=ys[k]*(1-w)+B.ys[kb]*w;
  }
  return P;
}

/* ── 신뢰도 트랙 ────────────────────────────────────────────────────
   «이 프레임의 위치를 얼마나 믿을 수 있나»를 0~1로 매긴다. 정확도를 올리는 게
   아니라 정직해지는 장치다 — 재구성이 완벽할 수 없으므로, 확실한 구간과 짐작인
   구간을 화면에서 구분해 준다.
   실측 오차와 맞물리는 두 가지로 만든다:
     · 가장 가까운 실측 앵커까지의 시간 (홀드아웃에서 공백이 길수록 오차가 컸다)
     · 그 구간에 이동 명령이 있었나 (명령을 빼면 오차가 5.3 -> 15.5 로 뛴다) */
function buildConf(P, pts){
  const n=P.n, cf=new F(n);
  const hard=[], cmd=[];
  for(const p of pts){
    if(p.src==='c'||p.src==='s'||p.src==='d'||p.src==='r') hard.push(p.t);
    else if(p.src==='m') cmd.push(p.t);
  }
  hard.sort((a,b)=>a-b); cmd.sort((a,b)=>a-b);
  let hi=0, ci=0, lastH=-1e9, lastC=-1e9;
  for(let k=0;k<n;k++){
    const t=k*PDT;
    while(hi<hard.length && hard[hi]<=t) lastH=hard[hi++];
    while(ci<cmd.length && cmd[ci]<=t) lastC=cmd[ci++];
    const nextH = hi<hard.length ? hard[hi] : 1e9;
    const gap = Math.min(t-lastH, nextH-t);        // 가까운 쪽 앵커까지
    let c = 1/(1+gap/6);                           // 6초 떨어지면 0.5
    if(t-lastC < 3) c = Math.min(1, c+0.15);       // 최근 명령이 있으면 조금 더 믿는다
    cf[k] = P.fl[k] ? Math.max(0.15, Math.min(1, c)) : 0;
  }
  return cf;
}
/* ── 먼 이동 감지 ────────────────────────────────────────────────────
   재구성된 경로에서 «걸어서는 못 가는 속도»로 LEAP_MIN 타일 넘게 옮겨 간 구간을 찾는다.
   이동기·귀환·부활 직후 순간이동, 그리고 추정이 빗나가 실측 스냅샷이 위치를 크게
   고친 경우(«위치 보정»)다. 그대로 두면 영웅이 맵을 가로질러 미끄러지거나 툭 사라져
   보이므로, 화면이 출발→도착 화살표를 미리 띄워 «멀리 옮겨 간다»를 알려 준다.
   LEAP_V: 한 스텝 이동이 이속의 1.8배를 넘으면 «빠름». LEAP_GAP 스텝까지 끊겨도 한 덩어리. */
const LEAP_V=SPEED*PDT*1.8, LEAP_MIN=10, LEAP_GAP=3;
function findLeaps(P, pts){
  const {n,xs,ys,fl}=P, out=[];
  let s=-1, e=-1;
  const flush=()=>{
    if(s<0) return;
    const d=Math.hypot(xs[e]-xs[s], ys[e]-ys[s]);
    if(d>=LEAP_MIN) out.push({t0:s*PDT, t1:e*PDT, x0:xs[s], y0:ys[s], x1:xs[e], y1:ys[e], d,
                              kind:leapKind(pts, s*PDT, e*PDT)});
    s=-1;
  };
  for(let k=0;k<n-1;k++){
    if(fl[k]!==1 || fl[k+1]!==1){ flush(); continue; }
    if(Math.hypot(xs[k+1]-xs[k], ys[k+1]-ys[k])>LEAP_V){ if(s<0) s=k; e=k+1; }
    else if(s>=0 && k+1-e>LEAP_GAP) flush();
  }
  flush();
  return out;
}
function leapKind(pts, t0, t1){
  for(const p of pts){
    if(p.t<t0-0.3) continue;
    if(p.t>t1+0.3) break;
    if(p.src==='j') return p.hz ? '귀환' : '이동기';
  }
  for(const p of pts){
    if(p.t>t0+0.1) break;
    if(p.src==='r' && t0-p.t<=REV_W) return '부활 후 이동';
  }
  return '위치 보정';
}
/* 지형 격자가 없으면 늘 통과 (기존 동작 유지).
   스냅샷 좌표는 정수라 가끔 «벽» 칸 위에 그대로 떨어진다. 그러면 어느 쪽으로도
   못 나가 다음 스냅샷까지 15초를 그 자리에 못박혔다 (실측 8경기 4건·59.6초).
   지금 선 칸이 막혀 있으면 «갈 수 있는 칸으로 나가는 이동»은 허용해 빠져나가게
   한다. 벽 띠를 가로지르지는 못한다. */
function canGo(x0,y0,x1,y1){
  if(typeof clearLine!=='function') return true;
  if(typeof walkable==='function' && !walkable(x0,y0))
    return walkable(x1,y1) || ((x1|0)===(x0|0) && (y1|0)===(y0|0));
  return clearLine(x0,y0,x1,y1);
}
/* ── 돌격병·용병(.hsd 의 mt) ────────────────────────────────────────
   세부 통계(minion_track.export)가 담은 라인 돌격병·용병의 «아는 자리»: 태어난 곳·죽은 곳(리플 기록, 1타일),
   게임이 10초마다 저장한 정확한 자리(그 재생이 남겼을 때), 같은 웨이브 동료의 자리. 그 사이는 직선으로 잇는다.
   형식: types[], u[[종류, 편(0 파랑 1 빨강 -1 중립), 태어난 루프, 죽은 루프(-1 끝까지), 루프0, x0, y0, d루프, x, y, …]],
   x·y 는 ×q(10). 화면 시각 = (루프 − 성문 열린 루프)/16 초. */
function decodeMt(mt, T0){
  const q=mt.q||10, out=[];
  for(const r of mt.u||[]){
    const n=(r.length-4)/3, L=new Float32Array(n), X=new Float32Array(n), Y=new Float32Array(n);
    let lp=0;
    for(let i=0;i<n;i++){ lp+=r[4+3*i]; L[i]=(lp-T0)/16; X[i]=r[5+3*i]/q; Y[i]=r[6+3*i]/q; }
    const ty=(mt.types||[])[r[0]]||'';
    out.push({ty, side:r[1], b:(r[2]-T0)/16, d:r[3]<0?Infinity:(r[3]-T0)/16, L, X, Y,
      merc:/^Merc/.test(ty), k:/Catapult/.test(ty)?3:/Wizard/.test(ty)?2:/Ranged/.test(ty)?1:0});
  }
  return out;
}
function mtAt(u, t){
  if(t<u.b || t>u.d || !u.L.length) return null;
  const L=u.L; let lo=0, hi=L.length-1;
  if(t<=L[0]) return [u.X[0],u.Y[0]];
  if(t>=L[hi]) return [u.X[hi],u.Y[hi]];
  while(hi-lo>1){ const m=(lo+hi)>>1; if(L[m]<=t) lo=m; else hi=m; }
  const f=(t-L[lo])/((L[hi]-L[lo])||1);
  return [u.X[lo]+(u.X[hi]-u.X[lo])*f, u.Y[lo]+(u.Y[hi]-u.Y[lo])*f];
}

/* ── 실측 좌표(.hsd 의 pos.live) ─────────────────────────────────────
   세부 통계(HotSDonut 위치 보강판)가 재생 중에 게임에서 직접 받아 적은 영웅 좌표.
   살아 있는 영웅마다 2게임루프(1/8초) 간격, 게임 속 값 그대로(×4096)다.
   형식 "seg-dd": 선수마다 [[루프0, x0, y0, ddx, ddy, …], 다음 구간…] — 살아 있는 한 토막이
   한 구간, 구간 안의 점마다 속도 += (ddx, ddy), 위치 += 속도, 루프 += step.
   루프는 게임 루프라 화면 시각은 (루프 − 성문 열린 루프) / 16 초.
   붙이면: 살아 있는 구간은 추정 경로를 실측으로 바꾸고(신뢰도 1), 구간 사이(사망)는
   «사망» 으로 둔다. 그 밖(사망 판정·부활 등)은 리플레이에서 읽은 그대로다. */
function decodeLive(live){
  const out={}, q=live.q||4096, step=live.step||2;
  for(const p in live.p){
    const segs=[];
    for(const sg of live.p[p]){
      let lp=sg[0], x=sg[1], y=sg[2], vx=0, vy=0;
      const n=1+((sg.length-3)>>1), L=new Float64Array(n), X=new Float32Array(n), Y=new Float32Array(n);
      L[0]=lp; X[0]=x/q; Y[0]=y/q;
      for(let i=3, j=1; i<sg.length; i+=2, j++){
        vx+=sg[i]; vy+=sg[i+1]; x+=vx; y+=vy; lp+=step;
        L[j]=lp; X[j]=x/q; Y[j]=y/q;
      }
      segs.push({L, X, Y});
    }
    out[p]=segs;
  }
  return out;
}
/* G 에 실측 좌표를 입힌다. -> {ok, heroes, err, med}
   다른 경기의 .hsd 를 막으려고, 리플레이 자체의 위치 기록(전투 스냅샷 등, 정수 타일)과
   같은 시각의 실측 좌표 거리 중앙값이 3타일을 넘으면 입히지 않는다. */
function applyLive(G, hsd){
  const live=hsd && hsd.pos && hsd.pos.live;
  if(!live || live.enc!=='seg-dd') return {ok:false, err:'이 .hsd 에는 실측 좌표(pos.live)가 없습니다 — 위치 보강판 세부 통계로 만든 것만 됩니다'};
  const T0=(G.raw && G.raw.gates_open_loop)||0, players=G.raw.players||{};
  const segsBy=decodeLive(live), lab={};
  for(const p in segsBy){ const pl=players[p-1]; if(pl) lab[p]=`${pl.name}(${pl.hero})`; }
  const sec=lp=>(lp-T0)/16;
  const at=(segs,t)=>{                     // 그 시각의 실측 위치 (구간 밖이면 null)
    for(const s of segs){
      const n=s.L.length, t0=sec(s.L[0]), t1=sec(s.L[n-1]);
      if(t<t0||t>t1) continue;
      let lo=0, hi=n-1;
      while(hi-lo>1){ const m=(lo+hi)>>1; if(sec(s.L[m])<=t) lo=m; else hi=m; }
      const a=sec(s.L[lo]), b=sec(s.L[hi]), u=b>a?(t-a)/(b-a):0;
      return {x:s.X[lo]+(s.X[hi]-s.X[lo])*u, y:s.Y[lo]+(s.Y[hi]-s.Y[lo])*u};
    }
    return null;
  };
  // 같은 경기인가: 리플레이의 실측 점(s/c/d) 과 견준다
  const ds=[];
  for(const p in lab){
    const h=G.heroes[lab[p]]; if(!h) continue;
    for(const q of h.pts){ if(q.src!=='c') continue; const v=at(segsBy[p], q.t); if(v) ds.push(Math.hypot(v.x-q.x, v.y-q.y)); }
  }
  ds.sort((a,b)=>a-b);
  const med=ds.length? ds[ds.length>>1] : Infinity;
  if(!ds.length || med>3) return {ok:false, med, err:`이 리플레이의 .hsd 가 아닌 것 같습니다 (리플레이 위치 기록과 거리 중앙값 ${isFinite(med)?med.toFixed(1):'—'}타일)`};
  /* 구간마다 믿을지: 게임이 실제와 다르게 재생한 판(.hsd check 실패)은 어느 순간부터 실측이
     실제 경기와 어긋난다(블랙하트 2026-11-28 아바투르: 352초부터 엉뚱한 자리에 멈춤).
     리플 자체의 위치 기록(c 스냅샷·d 사망·r 부활 — s 등장은 시각이 0:00 으로 눌려 있어 뺀다)마다 그 시각 ±0.25초 실측과의
     가장 가까운 거리를 재서 3칸을 넘으면 «어긋난 점». 실측 한 점은 앞뒤 가장 가까운 기록이
     둘 다 맞을 때만 쓴다(기록이 없는 짧은 구간은 그대로 쓴다). 어긋난 곳은 기존 추정으로 그린다. */
  const LIVE_TOL=3, WIN=0.25;
  const trim=(segs, anchors, deadAt)=>{
    const out=[]; let drop=0, bad=0, tot=0;
    for(const s of segs){
      const n=s.L.length, T=Array.from(s.L, sec), t0=T[0], t1=T[n-1];
      const an=[];
      for(const q of anchors){
        if(q.t<t0-WIN||q.t>t1+WIN) continue;
        let lo=0, hi=n-1; while(hi-lo>1){ const m=(lo+hi)>>1; if(T[m]<=q.t-WIN) lo=m; else hi=m; }
        let best=Infinity;
        for(let i=lo;i<n && T[i]<=q.t+WIN;i++) best=Math.min(best, Math.hypot(s.X[i]-q.x, s.Y[i]-q.y));
        if(!isFinite(best)) continue;
        an.push({t:q.t, ok:best<=LIVE_TOL}); tot++; if(best>LIVE_TOL) bad++;
      }
      an.sort((a,b)=>a.t-b.t);
      let a=0, start=-1;
      const flush=(e)=>{ if(start>=0 && e>start){ out.push({t:T.slice(start,e), X:s.X.slice(start,e), Y:s.Y.slice(start,e)}); } start=-1; };
      for(let i=0;i<n;i++){
        while(a<an.length && an[a].t<=T[i]) a++;
        const prev=a>0?an[a-1]:null, next=a<an.length?an[a]:null;
        const ok=(!prev||prev.ok) && (!next||next.ok) && !deadAt(T[i]);
        if(ok){ if(start<0) start=i; }
        else { flush(i); if(i>0) drop+=T[i]-T[i-1]; }
      }
      flush(n);
    }
    return {segs:out, drop, bad, tot};
  };
  let n=0, dropT=0; const dropBy={};
  for(const p in lab){
    const h=G.heroes[lab[p]]; if(!h||!h.path||!h.path.n) continue;
    const P=h.path, C=h.conf, segs=segsBy[p];
    // 리플 자체가 말하는 사망(d~r) — 실측보다 이것을 믿는다. 다르게 재생된 판은 실측의 사망 시각이 실제와 다르다
    const realDead=Uint8Array.from(P.fl, f=>f===2?1:0);
    const deadAt=t=>{ const k=Math.round(t/PDT); return k>=0 && k<P.n && realDead[k]===1; };
    const tr=trim(segs, h.pts.filter(q=>q.src==='c'||q.src==='d'||q.src==='r'), deadAt);
    if(tr.drop>0.5){ dropBy[lab[p]]={sec:Math.round(tr.drop), bad:tr.bad, of:tr.tot}; dropT+=tr.drop; }
    const keep=tr.segs;
    const inKeep=t=>{ for(const s of keep){ if(t>=s.t[0]&&t<=s.t[s.t.length-1]) return s; } return null; };
    for(let k=0;k<P.n;k++){
      const t=k*PDT;
      if(!inKeep(t)) continue;             // 실측이 없거나 어긋난 곳 — 리플의 추정·사망 그대로
      const v=at(segs,t); if(!v) continue;
      P.xs[k]=v.x; P.ys[k]=v.y; P.fl[k]=1; if(C) C[k]=1;
      // 사망은 실측의 빈 곳이 아니라 리플(d~r)로만 정한다 — 다르게 재생된 판에서 살아 있는 영웅이 회색이 됐다
    }
    h.live={segs:keep};
    h.leaps=findLeaps(P, h.pts);
    n++;
  }
  G.live={heroes:n, med, step:live.step||2, drop:dropBy, dropSec:Math.round(dropT)};
  return {ok:true, heroes:n, med, drop:dropBy, dropSec:Math.round(dropT)};
}
/* 실측 구간이면 1/8초 점 사이를 바로 보간 (0.1초 격자를 거치지 않는다) */
function liveAt(h, t){
  for(const s of h.live.segs){
    const n=s.t.length;
    if(t<s.t[0]||t>s.t[n-1]) continue;
    let lo=0, hi=n-1;
    while(hi-lo>1){ const m=(lo+hi)>>1; if(s.t[m]<=t) lo=m; else hi=m; }
    const a=s.t[lo], b=s.t[hi], u=b>a?(t-a)/(b-a):0;
    return {x:s.X[lo]+(s.X[hi]-s.X[lo])*u, y:s.Y[lo]+(s.Y[hi]-s.Y[lo])*u, dead:false, conf:1, live:true};
  }
  return null;
}

/* 격자 사이를 선형 보간해 돌려준다 — 이것이 «뚝뚝 끊김»을 없애는 핵심이다. */
function posAt(h, t){
  if(h.live){ const v=liveAt(h,t); if(v) return v; }
  const P=h.path; if(!P||!P.n) return null;
  const C=h.conf;
  const f=t/PDT;
  const at=(i,dead)=>({x:P.xs[i], y:P.ys[i], dead, conf:C?C[i]:1});
  if(f<=0) return P.fl[0]? at(0, P.fl[0]===2) : null;
  const last=P.n-1;
  if(f>=last) return P.fl[last]? at(last, P.fl[last]===2) : null;
  const i=f|0, a=P.fl[i], b=P.fl[i+1];
  if(!a) return b? at(i+1, b===2) : null;
  // 사망 구간은 보간하지 않는다 (시체가 미끄러지면 이상하다)
  if(!b || a===2 || b===2) return at(i, a===2);
  const u=f-i;
  return {x:P.xs[i]+(P.xs[i+1]-P.xs[i])*u, y:P.ys[i]+(P.ys[i+1]-P.ys[i])*u,
          dead:false, conf: C ? C[i]+(C[i+1]-C[i])*u : 1};
}

/* ---- 이벤트 분류·표기 ---- */
const CAT = e=>{
  if(e.e==='PlayerDeath')return'kill';
  if(e.e==='structure_died'||e.e==='TownStructureDeath')return'struct';
  if(e.e==='JungleCampCapture')return'merc';
  if(/Tribute|Curse|Altar|Shrine|Temple|Terror|Seed|Plant|Immortal|Punisher|Payload|Doubloon|Gem|Skull|Warhead|Cannon|Blackheart|Dragon|Garden/i.test(e.e))return'obj';
  if(e.e==='LevelUp'||e.e==='TalentChosen'||e.e==='TeamLevel')return'grow';
  return 'misc';
};
/* 리플레이 통계 사건 이름(게임이 영어 낱말로 남김) → 화면 이름. 2026-11-28 점검 요청 06.
   모르는 이름은 낱말 사이를 띄어 보여 준다(GatesOpen → Gates Open). 원래 이름은 마우스를 올리면 보인다. */
const EV_KO = {
  GameStart:'게임 시작', GatesOpen:'문 열림', PlayerInit:'선수 입장', PlayerSpawned:'영웅 등장',
  RegenGlobePickedUp:'재생의 구슬 획득', JungleCampInit:'용병 캠프 생성',
  EndOfGameXPBreakdown:'경기 끝 · 경험치 정리', EndOfGameTimeSpentDead:'경기 끝 · 죽어 있던 시간',
  EndOfGameTalentChoices:'경기 끝 · 특성 기록', EndOfGameRegenMasterStacks:'경기 끝 · 재생의 달인 중첩',
  EndOfGameUpVotesCollected:'경기 끝 · 추천 수',
  TributeCollected:'공물 획득', RavenCurseActivated:'까마귀 군주의 저주',
  ImmortalDefeated:'불멸자 처치', AltarCaptured:'제단 점령', TownCaptured:'마을 점령',
  SixTownEventStart:'요새 여섯 점령 시작', SixTownEventEnd:'요새 여섯 점령 끝',
  DragonKnightActivated:'용기사 깨움', GardenTerrorActivated:'정원 공포 깨움',
  SkyTempleActivated:'사원 깨어남', SkyTempleCaptured:'사원 점령', SkyTempleShotsFired:'사원 포격',
  SpidersSpawned:'거미 등장', 'Infernal Shrine Captured':'불지옥 신단 점령', 'Punisher Killed':'응징자 처치',
  LootSprayUsed:'스프레이 사용', LootVoiceLineUsed:'대사 사용', LootWheelUsed:'감정 표현 사용'
};
const evName = n => EV_KO[n] || String(n||'').replace(/([a-z])([A-Z])/g,'$1 $2');
const fmtT = s=>String(Math.floor(s/60)).padStart(2,'0')+":"+String(Math.floor(s%60)).padStart(2,'0');
function span(txt, team){ const c=team===0?'b':team===1?'r':'g'; return `<b class="${c}">${txt}</b>`; }
/* "이름(영웅)" 라벨 -> 영웅 아이콘을 붙인 색 라벨 */
function nameHTML(label, players){
  const t=teamOf(label,players);
  const hero=(String(label||'').match(/\((.+)\)$/)||[])[1];
  const hd=hero?heroByName(hero):null;
  const ic=hd?`<img class="li" src="../shared/icons/${hd.icon}" alt="">`:'';
  return `<b class="${t===0?'b':t===1?'r':'g'}">${ic}${label}</b>`;
}
/* 로그용 «아이콘만» 표기 — 인게임 킬 알림처럼 초상화만 늘어놓는다.
   닉네임은 길어서 줄이 넘쳤다. 이름은 마우스를 올리면(title) 보인다.
   아이콘을 못 찾으면 예전처럼 글자 라벨로 돌아간다. */
function heroIcHTML(label, players, extra){
  const t=teamOf(label,players);
  const hero=(String(label||'').match(/\((.+)\)$/)||[])[1];
  const hd=hero?heroByName(hero):null;
  if(!hd) return nameHTML(label,players);
  const safe=String(label).replace(/"/g,'&quot;');
  return `<img class="ki ${t===0?'b':t===1?'r':'g'}${extra?' '+extra:''}" src="../shared/icons/${hd.icon}" alt="${safe}" title="${safe}">`;
}
/* 추정치 딱지 — 리플레이에 없어서 추론한 값 옆에 붙인다 */
function estB(why){ return `<u class="estb" title="${why}">추정치</u>`; }
const EST_WHY = {
  struct: '리플레이는 건물을 «누가» 부쉈는지 거의 남기지 않습니다 (실측 39건 중 4건). '
        + '건물이 붙어 있는 진영으로 부순 팀을 추론한 값입니다.',
  pos:    '위치는 15초 간격 스냅샷과 이동(끌기 포함)·조준·귀환 명령으로 되살린 값입니다. '
        + '표본 검증 오차 평균 3.3 · 중앙값 2.2 타일.',
  lvxp:   '레벨 문턱값은 리플레이에 없습니다. 표본 8판의 30초 간격 기록에서 뽑은 하한입니다.',
  pie:    '영웅별 «항목 경험치» 는 리플레이에 없습니다. 그 항목을 만든 사건 수로 나눈 비율입니다.',
  pieLive:'점수표의 경험치 기여도는 경기 최종값 하나뿐입니다. '
        + '그 시각의 항목별 팀 경험치를 사건 수 비율로 나눈 값입니다 (검증 오차 평균 2.0%p).',
  apm:    'APM 은 분 단위로만 남습니다. 구간에 걸친 분들의 평균으로 어림한 값입니다.',
  lvfall: '경험치 기록이 없어 선수들의 최고 레벨로 어림한 값입니다.',
};

function evHTML(e, players){
  const tm = v => v==null?null:(Math.round(v)===1?0:1);
  let ic='•', body='';
  switch(CAT(e)){
    case 'kill':{ ic='💀';
      // 인게임 킬 알림 꼴: [처치 관여자들] ▸ [죽은 영웅]. 리플레이의 killers 는
      // «관여자 목록»이라 막타가 누군지는 모른다 — 그래서 킬/어시를 나누지 않고 나란히 둔다.
      const ks=(e.killers||[]).map(k=>heroIcHTML(k,players)).join('');
      body=`<span class="kf">${ks}${ks?'<span class="kx">▸</span>':''}${heroIcHTML(e.player,players,'dead')}</span>`; break; }
    case 'struct':{
      const k=(typeof structKind==='function')?structKind(e.UnitType||e.unit)
              :{ko:(e.UnitType||e.unit||'건물').replace(/^Town/,''), ic:'🏰'};
      ic=k.ic;
      body=`<b class="g">${k.ko}</b> 파괴`
         + (e.killers && e.killers.length
              ? ` <span class="kf">`+e.killers.map(k=>heroIcHTML(k,players)).join('')+`</span>`
              : estB(EST_WHY.struct)); break; }
    case 'merc':{ ic='⚔️'; body=`${span((e.CampType||'용병'), tm(e.TeamID))} 점령 <span class="dim">(캠프 ${e.CampID??'?'} · ${tm(e.TeamID)===0?'1팀':'2팀'})</span>`; break; }
    case 'obj':{ ic='🪶'; body=`<b class="g" title="${e.e}">${evName(e.e)}</b>` + (e.TeamID?` <span class="dim">${tm(e.TeamID)===0?'1팀':'2팀'}</span>`:''); break; }
    case 'grow':{ ic='⬆';
      // 레벨은 팀 공통이고 특성도 같은 티어에서 갈리므로 «팀 한 줄» 로 묶어 둔다
      // (선수마다 찍으면 데모 한 판이 195줄이 된다 -> 46줄).
      if(e.e==='TeamLevel'){
        body = span((e.team?'2팀':'1팀'), e.team) + ` <b class="g">레벨 ${e.lv}</b>`
             + (e.picks.length ? ` <span class="talstrip">` + e.picks.map(p=>
                 `<span class="tp" title="${p.hero} · ${p.ko}">`
                 + (p.ic?`<img src="talents/${p.ic}.webp" alt="">`:'')
                 + (heroByName(p.hero) ? `<img class="ki sm" src="../shared/icons/${heroByName(p.hero).icon}" alt="${p.hero}">` : p.hero)
                 + `</span>`).join('') + `</span>` : '');
      }else{
        body = e.e==='LevelUp' ? `${nameHTML(e.player??'?',players)} <span class="dim">레벨 ${e.Level??''}</span>`
             : `${nameHTML(e.player??'?',players)} <span class="dim">특성: ${e.PurchaseName??''}</span>`;
      }
      break; }
    default:{ body=`<b class="g" title="${e.e}">${evName(e.e)}</b>`; }
  }
  return `<span class="t">${fmtT(e.t)}</span><span class="ic">${ic}</span><span>${body}</span>`;
}
