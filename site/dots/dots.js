/* 도트 3D 뷰어 — 모든 영웅을 동작 9개로 돌려 보는 화면.
   자료는 전부 생성물이다(30_voxel/만들기/make_site.py): list.json · data/<id>.dot(동작 9개) · dot3d.js(재생기).
   이 파일과 index.html 만 손으로 고친다. 설명은 docs/apps/dots.md.

   전체 화면은 고른 동작 하나를 모든 영웅으로(멈춘 모습, 마우스로 가리킨 영웅만 움직인다), 영웅 하나를 열면 동작 9개를 3×3 으로.
   변신(list.json 의 forms)은 전체 화면에 따로 나오지 않는다: 그 영웅을 열면 «변신» 줄이 생기고, 누르면 변신한 모습의 동작 9개가 바로 나온다.
   모든 영웅이 같은 박자(BEAT)로 움직이고, 장면이 바뀐 칸만 다시 그린다. 받는 것은 화면에 보이는 영웅뿐.
   화면은 60fps 로 돈다: 오래 걸리는 셈(장면의 겉면)은 일꾼(bake.js)이 따로 하고, 돌리는 동안은 안쪽 선을 지우고, 그래도 느린 기기에서는 화소를 줄인다. */
'use strict';
(() => {
const $ = s => document.querySelector(s), view = $('#view'), cv = $('#c'), tags = $('#tags'), find = $('#find');
const EN = (() => { try { return localStorage.getItem('scrap.lang') === 'en'; } catch { return false; } })();
const call = h => EN ? h.en : h.ko;                         // 낱말표에 맡기면 «초» 가 시간의 s 가 된다
const esc = s => String(s).replace(/[<&"]/g, x => ({ '<': '&lt;', '&': '&amp;', '"': '&quot;' })[x]);
const say = (text, stay) => { const m = $('#msg'); m.hidden = !text; m.textContent = text || ''; if (stay) tags.hidden = cv.hidden = true; };

if (typeof DecompressionStream === 'undefined' || !document.createElement('canvas').getContext('webgl2')) {
  say('이 브라우저에서는 3D 도트를 볼 수 없습니다. 크롬·엣지·사파리를 최신으로 올려 주세요.', true); return;
}

const SLOTS = ['서 있기', '이동', '빠른 이동', '공격', '스킬', '캐스팅', '기절', '허우적', '죽음'];
const VIEW = [[.49, .24], [0, 0], [Math.PI / 2, 0], [Math.PI, 0], [0, 65 * Math.PI / 180]];                  // 3D 정면 옆 뒤 위
const BEAT = 33, PACE = .99;                               // 한 프레임(ms, 초당 30장). 굽는 쪽(dots.py 의 TICK)과 같다 · 시계를 조금 늦춰 한 프레임이 60Hz 화면의 꼭 두 번이 되게 한다(33.3ms)
const BACK = { gray: [.361, .380, .459], dark: [.13, .16, .23], light: [.80, .84, .90] };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
// h 영웅 번호(-1 전체) · r 역할 · t 분류 · k 동작 · z 크기 · p 방향 · run 재생 중인가 · v 빠르기 · o 외곽선 · w 선 굵기(칸) · l 선 색 · b 배경
const S = { h: -1, r: '', t: '', k: '서 있기', z: 'real', p: 0, run: !calm, v: 1, o: 'auto', w: .5, l: 'own', b: 'auto', q: '', from: -1 };   // from 변신을 열기 전에 보던 영웅
let D = [], P, ver = '', count = 0, one = -1, cells = [], full = 0, back = 0, home = 0, clock = 0, dirty = true, some = false, hot = null, az, el, zm, horse = null;
const reset = () => { [az, el] = VIEW[S.p]; zm = 1; }; reset();
// dirty 모두 다시 그린다 · some 바뀐 칸만 · hot 전체 화면에서 가리킨 칸. 시각은 하나(clock)고, 멈춰 놓고 프레임을 넘기면 칸마다 어긋난 만큼을 shift 에 적는다
const shift = new Map(), key = c => c.i + c.k, start = () => { clock = 0; shift.clear(); }, beat = () => Math.floor(clock / BEAT) * BEAT;
const theme = () => document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const ground = () => S.b === 'auto' ? (theme() === 'dark' ? 'dark' : 'gray') : S.b;

// ---- 일꾼: 장면의 겉면을 화면과 따로 만든다. 지금 보일 것(want)부터, 놀 때는 보이는 칸의 다음 장면들을 미리. 일꾼을 못 쓰면 그리면서 조금씩 만든다
const kin = {}, busy = new Set(); let hand = null, want = [], ahead = true;
try { hand = new Worker('bake.js' + new URL(document.currentScript.src).search);          // 재생기와 같은 판(?v=)으로
  hand.onmessage = ({ data: { id, key, o } }) => { busy.delete(id + key); if (o) kin[id].seen.set(key, o); else lone(); some = true; feed(); };
  hand.onerror = e => { e.preventDefault?.(); lone(); };
} catch { hand = null; }
function lone() { hand?.terminate(); hand = null; busy.clear(); some = true; }
function feed() {
  const ask = (H, c, f) => { const key = c * 4096 + f; if (H.seen.has(key) || busy.has(H.id + key)) return false; busy.add(H.id + key); hand.postMessage({ id: H.id, c, f }); return true; };
  while (hand && busy.size < 2 && want.length) ask(...want.shift());
  if (!hand || busy.size >= 2 || !ahead) return;
  const live = cells.filter(c => c.line && !c.none && seen(c) && (S.h >= 0 || c === hot)), far = Math.max(0, ...live.map(c => c.line.list.length));
  for (let d = 1; d < far; d++) for (const c of live) { const L = c.line.list, p = L[((c.pos || 0) + d) % L.length]; if (d < L.length && p.c >= 0 && ask(load(c.i), p.c, p.f) && busy.size >= 2) return; }
  if (!busy.size) ahead = false;
}

// ---- 받기: 영웅은 처음 보일 때
async function grab(path, v) {
  const r = await fetch('data/' + path + (v ? '?v=' + v : '')); if (!r.ok) throw new Error(path + ' ' + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer()), H = await DOT.open(bytes); H.id = path; kin[path] = H; hand?.postMessage({ id: path, bytes }); return H; }
function load(i) {                                          // i 영웅 번호, 또는 짝의 자료(pair)
  const o = D[i] || i;
  if (!o.H && !o.wait) o.wait = grab(o.id + '.dot', o.v)
    .then(h => { o.H = h; o.bad = false; if (S.h === i) show(); some = true; })
    .catch(e => { console.warn(o.id, e); o.bad = true; if (S.h === i) show(); setTimeout(() => { o.wait = null; dirty = true; if (S.h === i) show(); }, 5000); });
  return o.H;
}
const ride = () => { if (horse === null) { horse = false; grab('Horse.dot', ver).then(h => { horse = h; dirty = true; }, () => { horse = null; }); } return horse; };

// ---- 단추
const PANEL = [
  ['역할', 'r', null, 0], ['분류', 't', null, 0],
  ['보는 방향', 'p', [['3D', 0], ['정면', 1], ['옆', 2], ['뒤', 3], ['탑뷰', 4]]],
  ['크기', 'z', [['실제 비율', 'real'], ['칸에 맞춤', 'fit']], 0],
  ['빠르기', 'v', [['보통', 1], ['천천히', .3], ['아주 천천히', .1]]],
  ['외곽선', 'o', [['자동', 'auto'], ['바깥만', 'out'], ['바깥+안쪽', 'both'], ['없음', 'none']]],
  ['선 굵기', 'w', [['굵게', .5], ['얇게', .2]]],
  ['선 색', 'l', [['제 색', 'own'], ['검정', '#000000'], ['흰색', '#ffffff'], ['파랑', '#4099ff'], ['빨강', '#ff4538']]],
  ['배경', 'b', [['자동', 'auto'], ['회색', 'gray'], ['어둡게', 'dark'], ['밝게', 'light']]]];
function chips(box, key, opts) {
  box.innerHTML = opts.map(([o, v]) => `<button type="button" class="b" data-k="${key}" data-v="${esc(v)}">${esc(o)}</button>`).join('');
  box.querySelectorAll('button').forEach((b, j) => b.onclick = () => {
    S[key] = opts[j][1];
    if (key === 'p') { aim(S.p); return; }
    if ('krzt'.includes(key)) { one = -1; start(); view.scrollTop = 0; show(); } else press();
  });
}
function build() {
  const uniq = (key, order) => [['모두', '']].concat([...new Set(D.filter(h => !h.form).map(h => h[key]))].filter(Boolean).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(x => [x, x]));
  const panel = $('#panel');
  for (const [name, key, opts, only] of PANEL) {
    const s = document.createElement('section'); if (only === 0) s.dataset.all = '';
    s.innerHTML = `<h2>${name}</h2><div class="row"></div>`; panel.append(s);
    chips(s.lastElementChild, key, opts || (key === 'r' ? uniq('role', ['전사', '투사', '원거리 암살자', '근접 암살자', '치유사', '지원가'])
      : uniq('type', ['인간형', '아인형', '천사형', '괴물형', '동물형', '기계형'])));
    if (key === 'l') { const l = document.createElement('label'); l.innerHTML = '<span>직접 고르기</span><input type="color" id="pick" value="#4099ff">'; s.append(l);
      l.lastElementChild.oninput = e => { S.l = e.target.value; press(); }; }
  }
  chips($('#acts'), 'k', SLOTS.map(k => [k, k]));
}
function press() {
  const o = D[S.h];
  document.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', String(S[b.dataset.k]) === b.dataset.v));
  document.querySelectorAll('[data-all]').forEach(s => s.hidden = !!o); $('#acts').hidden = !!o;
  for (const id of ['all', 'prev', 'next', 'back1', 'pause', 'next1']) $('#' + id).hidden = !o;
  $('#over').setAttribute('aria-pressed', S.p === 4); document.body.classList.toggle('big', one >= 0);
  $('#pause').classList.toggle('run', S.run); const act = S.run ? '멈춤' : '재생'; if (press.act !== act) $('#pause span').textContent = press.act = act;
  document.body.classList.toggle('one', !!o);
  const who = o ? call(o) : '도트 3D 뷰어'; if (press.who !== who) $('#who').textContent = press.who = who;       // 영어판이 바꿔 둔 글을 건드리지 않게 바뀔 때만
  forms(o);
  const a = $('#about'), want = o ? `${[o.role, o.role2].filter(Boolean).map(r => `<span>${esc(r)}</span>`).join(' · ')} · <span>${esc(o.type)}</span> · <span>동작 ${Object.keys(o.slot).length}개</span>`
    : `<span>영웅 ${count}명 · 동작 ${SLOTS.length}개</span>`;
  if (press.about !== want) a.innerHTML = press.about = want;
  if (/^#/.test(S.l)) $('#pick').value = S.l;
  tags.className = ground() === 'light' ? 'ink' : ''; $('#msg').style.color = ground() === 'light' ? '#1c2536' : '#f5f7fc'; dirty = true;
}

// ---- 변신 줄: 영웅(또는 그 변신)을 보고 있을 때만. [기본 모습, 변신…] 을 누르면 그 모습의 동작 9개로 바로 간다
// 바이킹의 습격 함선처럼 여러 영웅이 함께 쓰는 변신은 «기본 모습» 이 들어온 영웅(S.from)으로 돌아간다
const idx = id => D.findIndex(h => h.id === id);
function family(i) { const o = D[i]; if (!o) return null;
  const base = !o.form ? i : D[S.from]?.forms?.includes(o.id) ? S.from : idx(o.of[0]);
  return D[base]?.forms ? [base, ...D[base].forms.map(idx).filter(j => j >= 0)] : null; }
function forms(o) { const box = $('#forms'), f = o && family(S.h), want = f ? f.join() + '|' + S.h : '';
  box.hidden = !f; if (forms.was === want) return; forms.was = want; if (!f) { box.innerHTML = ''; return; }
  const name = (j, n) => n ? '기본 모습' : EN ? D[j].en.split(' · ').pop() : D[j].label;
  box.innerHTML = '<span>변신</span>' + f.map((j, n) => `<button type="button" class="b" aria-pressed="${j === S.h}">${esc(name(j, !n))}</button>`).join('');
  box.querySelectorAll('button').forEach((b, n) => b.onclick = () => { if (f[n] !== S.h) go(f[n], true, one); }); }

// ---- 어느 영웅을 보나: 주소 ?hero=<id> 와 늘 같다
const at = q => { q = (q || '').toLowerCase(); return q ? D.findIndex(h => [h.id, h.ko, h.en, ...h.also || []].some(n => (n || '').toLowerCase() === q)) : -1; };
function go(i, push = true, keep = -1) {                  // keep: 크게 보던 동작을 다음 영웅에서도
  if (S.h < 0) home = view.scrollTop;
  if (i >= 0 && !D[i].form) S.from = i;
  S.h = i; one = keep; start(); zm = 1;
  if (i >= 0) S.q = find.value = '';
  if (push) history.pushState(null, '', i < 0 ? location.pathname : '?hero=' + encodeURIComponent(D[i].id));
  document.title = (i < 0 ? '' : call(D[i]) + ' · ') + (EN ? 'Pixel 3D Viewer' : '도트 3D 뷰어') + ' · HotS Scrap';
  view.scrollTop = 0; show(); if (i < 0) view.scrollTop = home;
}

// ---- 한 칸에 보일 것: {i 영웅, title 이름 조각들, sub 작은 글, names 단계, fit, up, mount, line 시간줄, cut 프레임들}
const plain = (H, c, loop) => { const o = H.clip[c], list = o.ms.map((m, f) => ({ c, f, e: o.end[f], s: -1 }));
  if (!loop) list.push({ c, f: list.length - 1, e: o.total + 700, s: -1 }); return { list, total: list.at(-1).e }; };
// 넘길 프레임들: BEAT 마다 하나(안 움직이는 동안도 센다 → 어느 영웅이나 프레임 수 = 길이). 시간줄에서 처음 나오는 차례대로 한 번씩이라
// 되풀이와, 기술 뒤에 잠깐 서 있는 동안은 빠진다 — 적힌 프레임 수와 같다
function cuts(line, end) { const out = [], seen = new Set(); let t = 0;
  for (const p of line.list) { if (t >= end) break; const k = p.c + '_' + p.f;
    if (p.c >= 0 && !seen.has(k)) { seen.add(k); for (let b = Math.ceil(t / BEAT) * BEAT; b < p.e; b += BEAT) out.push({ c: p.c, f: p.f, t: b, p: t }); } t = p.e; } return out; }
// 시각 t(그 장면은 s 에 시작)가 몇째 프레임인가
const nth = (cut, p, t, s) => { const i = cut.findIndex(f => f.c === p.c && f.f === p.f); if (i < 0) return -1;
  let n = i; while (cut[n + 1]?.p === cut[i].p && cut[n + 1].t - cut[i].p <= t - s) n++; return n; };
const flat = f => [f[0], f[2], f[2], f[3]];
const mini = (H, m) => ({ what: m.sub, names: [], use: [m.c], up: m.up, mount: m.mount, line: plain(H, m.c, m.loop), cut: cuts(plain(H, m.c, true), 1 / 0) });
function skill(H, s) { const use = [...new Set(s.step.map(t => t.c).filter(c => c >= 0))], names = [];
  for (const t of s.step) if (t.role !== '돌아오기' && names.at(-1) !== t.ko) names.push(t.ko);
  return { what: s.names.map(n => n[0] === '평타' ? (/^공격 \d+$/.test(n[1]) ? '' : n[1]) : n.join('\t')).filter(Boolean).join(' · '), said: s.names.map(n => n.join(' ')), names: names.length > 1 ? names : [], use, up: 0, line: H.line(s), cut: cuts(H.line(s), H.line(s, 0).total) }; }
// 평타와 기술이 같은 동작이면 한 칸에 두 이름이 들어 있다(트레이서)
const only = (H, hit) => H.skill.map(s => ({ ...s, names: s.names.filter(n => (n[0] === '평타') === hit) })).filter(s => s.names.length);
function slot(H, k) {                                       // 동작 한 칸
  if (k === '공격' || k === '스킬') { const l = only(H, k === '공격'); return l.length ? skill(H, l[0]) : null; }
  const m = H.mini.find(m => m.ko === k); return m ? mini(H, m) : null; }
const search = q => scrapSearch.filter(D.filter(h => !h.form), q, h => [h.ko, h.en, h.id, ...h.also || []]);       // 변신은 그 영웅 안에서만
function items() {
  if (S.h >= 0) return load(S.h) ? SLOTS.map(k => ({ i: S.h, k, title: k, sub: [], names: [], fit: flat(D[S.h].slot[k] || stand(S.h)) })) : [];
  const hit = S.q ? new Set(search(S.q)) : null;
  return D.map((h, i) => ({ i, k: S.k, title: call(h), sub: [], names: [] }))
    .filter(t => { const h = D[t.i]; return !h.form && (!hit || hit.has(h)) && (!S.r || h.role === S.r || h.role2 === S.r) && (!S.t || h.type === S.t); });
}

// ---- 늘어놓기
// 같이 보이는 칸끼리 크기가 같아 보이게: 흔한 크기를 바탕으로 하고, 그보다 큰 동작만 저 혼자 작게(1.5배까지)
const level = (f, usual) => f.map((x, j) => Math.max(usual[j], Math.min(x, usual[j] * 1.5)));
function show() {
  if (!P) return;
  hot = null; press();
  const all = items().map((t, j) => ({ ...t, j }));
  if (S.h >= 0 && all.length) { const usual = [0, 1, 2, 3].map(j => all.map(t => t.fit[j]).sort((a, b) => a - b)[Math.floor((all.length - 1) * .7)]);
    for (const t of all) t.fit = level(t.fit, usual); }
  if (all.length && one >= all.length) one = -1;
  bar(null);
  const list = one >= 0 ? all.slice(one, one + 1) : all, W = view.clientWidth, Hh = view.clientHeight, n = list.length, wide = W < 600 ? 112 : 170;
  let nc = 1; if (S.h >= 0) nc = Math.min(3, n) || 1; else while (nc < n && Math.ceil(n / nc) * W / nc > Hh && W / (nc + 1) >= wide) nc++;
  const nr = Math.ceil(n / nc) || 1, w = W / nc, h = Math.max(Hh / nr, Math.min(Hh, w, S.h < 0 ? w : 170));
  full = h * nr; cells = list.map((t, j) => ({ ...t, x: j % nc * w, y: (j / nc | 0) * h, w, h, was: -2, wait: true }));
  if (S.h < 0 && S.z === 'real') full = row(W);
  const o = D[S.h];
  say(o && !o.H ? (o.bad ? '자료를 받지 못했습니다. 잠시 뒤 다시 받습니다.' : '받는 중…') : !n ? '맞는 영웅이 없습니다.' : '');
  tags.style.height = full + 'px';
  const tag = S.h < 0 ? 'a' : 'b';
  tags.innerHTML = cells.map(c => `<${tag}${S.h < 0 ? ` href="?hero=${encodeURIComponent(D[c.i].id)}"` : ''} ${one < 0 ? ' class="box"' : ''} style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px"></${tag}>`).join('');
  cells.forEach((c, j) => { c.tag = tags.children[j]; if (S.h < 0) c.tag.onfocus = () => { if (c.tag.matches(':focus-visible')) point(c); }, c.tag.onblur = () => point(null), c.tag.onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(c.i); }; label(c); });
  const over = full > Hh + 1;
  view.style.touchAction = over ? 'pan-y' : 'none';          // 넘치면 위아래로 밀기 = 굴리기, 옆으로 밀기 = 돌리기
  const hint = [S.h < 0 && !touch && !calm ? '영웅을 가리키면 움직입니다' : '', S.h < 0 ? '영웅을 누르면 동작 9개' : one >= 0 ? '다시 누르면 9개로' : '하나를 누르면 크게', over && touch ? '옆으로 밀면 돌아갑니다' : '끌면 돌아갑니다', over ? '' : touch ? '두 손가락으로 확대' : '휠로 확대', touch ? '' : '두 번 누르면 각도 처음으로', touch || S.h < 0 ? '' : '← → 프레임', touch || S.h < 0 ? '' : '스페이스 멈춤·재생', touch ? '' : 'T 탑뷰']
    .filter(Boolean).map(s => `<span>${s}</span>`).join(' · ');
  if (show.hint !== hint) $('#hint').innerHTML = show.hint = hint;
  dirty = true;
}
// 보는 방향을 바꾼다. 전체 화면은 줄 높이가 각도에 따라 달라지므로 다시 늘어놓고, 보던 줄을 그대로 보인다
function aim(p) { const c = S.h < 0 && view.scrollTop > 0 && cells.find(c => c.y + c.h / 2 > view.scrollTop), gap = c && view.scrollTop - c.y;
  S.p = p; reset(); show(); if (c) view.scrollTop = cells.find(x => x.i === c.i).y + Math.min(0, gap); }
// 전체 화면에서 멈춰 있을 모습: 크게 움직이는 동작은 가장 크게 벌어진 때, 죽음은 쓰러진 뒤, 나머지는 첫 장면
function pose(H, c) {
  if (c.k === '죽음') return c.cut.at(-1).t;
  if (!/이동|공격|스킬|허우적/.test(c.k)) return 0;
  const at = q => H.clip[q.c].at.subarray(q.f * H.K * 3, (q.f + 1) * H.K * 3), first = at(c.cut[0]), far = c.cut.map(q => at(q).reduce((a, x, i) => a + Math.min(12, Math.abs(x - first[i])), 0));
  return c.cut[far.indexOf(Math.max(...far))].t;
}
// 이름표 자리(화소) [위, 아래]: 영웅 화면은 위, 전체 화면은 발밑 — 어느 모델의 이름인지 헷갈리지 않게
const room = () => S.h >= 0 ? [47, 3] : S.k === '공격' || S.k === '스킬' ? [8, 58] : [8, 28];
const deep = se => 1.6 + .45 * se * se;                    // 내려다볼수록 앞뒤 길이가 온전히 보인다(반지름의 몇 배를 높이로 잡나)
const stand = i => { const s = D[i].slot; return (s['서 있기'] || Object.values(s)[0]).map((x, j) => Math.max(x, [10, 6, 6, 6][j])); };
// 실제 크기 비율: 도트 하나의 크기가 모두 같다. 작은 영웅부터 줄을 채우고, 한 줄은 바닥을 맞춘다
function row(W) {
  const R = W < 600 ? 2.5 : 3.6, tall = el > .7, e = tall ? el : .24, se = Math.sin(e), ce = Math.cos(e);
  for (const c of cells) { const s = D[c.i].slot, a = stand(c.i), b = s[S.k] || a;
    c.fit = c.real = a.map((x, j) => Math.round(Math.max(x, Math.min(b[j], x * 1.6)))); c.need = Math.min(W, Math.max(W < 600 ? 84 : 112, (c.fit[2] * 2 + 6) * R)); }
  // 길 잃은 바이킹처럼 묶인 영웅은 가장 큰 쪽의 자리에 나란히
  const most = {}; for (const c of cells) { const g = D[c.i].group; if (g) most[g] = Math.max(most[g] || 0, c.fit[0]); }
  const band = c => D[c.i].group || '', size = c => most[band(c)] || c.fit[0], [high, low] = room();
  const lack = c => S.k in D[c.i].slot ? 0 : 1;                                      // 그 동작이 없는 영웅은 맨 뒤
  cells.sort((a, b) => lack(a) - lack(b) || size(a) - size(b) || (band(a) < band(b) ? -1 : band(a) > band(b) ? 1 : 0));
  let y = 0;
  for (let i = 0; i < cells.length;) { let n = 0, sum = 0; while (i + n < cells.length && (!n || sum + cells[i + n].need <= W)) {
      const g = band(cells[i + n]);                                                  // 묶음이 줄 끝에서 갈라질 것 같으면 다음 줄로
      if (n && g && band(cells[i + n - 1]) !== g) { const all = cells.slice(i + n).filter(c => band(c) === g).reduce((a, c) => a + c.need, 0); if (all <= W && sum + all > W) break; }
      sum += cells[i + n++].need; }
    const r = cells.slice(i, i + n), top = Math.max(...r.map(c => c.fit[0])), tip = Math.max(...r.map(c => tall ? c.fit[3] : Math.min(c.fit[1], c.fit[2]))), h = (top * ce + tip * deep(se) * se + 4) * R + high + low, more = i + n < cells.length || sum > W * .7 ? W / sum : 1;
    let x = 0; for (const c of r) { c.x = x; c.y = y; c.w = c.need * more; c.h = h; c.px = Math.min(R, c.w / (c.fit[2] * 2 + 2)); c.row = top; x += c.w; }
    i += n; y += h; }
  return y;
}
// 글은 조각마다 따로 싼다 — 영어판이 조각 단위로 바꿔 끼운다(shared/i18n.js)
const bits = a => a.filter(Boolean).map(s => s.split(/(\t| · )/).map(x => /^(\t| · )$/.test(x) ? x.replace('\t', ' ') : (/^\d+프레임$/.test(x) ? '<em></em>' : '') + `<span>${esc(x)}</span>`).join('')).join(' · ');
function label(c) {
  const part = c.sub.filter(Boolean), sub = (c.w < 170 && !c.names.length ? part.map(x => bits([x])) : [bits(part)]).filter(Boolean);   // 좁으면 이름과 프레임을 두 줄로
  c.tag.innerHTML = `<span class="t">${bits([c.title])}</span>` + (c.names.length ? `<i>${c.names.map(n => `<u>${esc(n)}</u>`).join('')}</i>` : '') + sub.map(x => `<i>${x}</i>`).join('');
  c.el = [...c.tag.querySelectorAll('u')]; c.em = c.tag.querySelector('em'); c.was = -2;
}
const seen = c => c.y + c.h > view.scrollTop && c.y < view.scrollTop + view.clientHeight;

// ---- 그리기: 손댔을 때는 모두(dirty), 그냥 움직일 때는 장면이 바뀐 칸만
function draw() {
  const q = Math.min(2, devicePixelRatio || 1) * (turning ? fine : 1), W = Math.round(cv.clientWidth * q), Hh = Math.round(cv.clientHeight * q), t0 = performance.now();
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; dirty = true; }
  const bg = BACK[ground()], shade = bg.map(x => x * .87), all = dirty; dirty = some = false; if (all) P.clear(bg);
  const ready = u => { if (!u || u.c < 0 || u.hero.seen.has(u.c * 4096 + u.f)) return true;
    if (hand) want.push([u.hero, u.c, u.f]); else if (performance.now() - t0 < 10) return true; else some = true; return false; };
  want = [];
  for (const c of cells) {
    if (!seen(c)) continue;
    const H = load(c.i); if (!H) continue;
    if (c.wait) { c.wait = false; const s = slot(H, c.k), big = D[c.i].slot[c.k]; c.none = !s;
      if (s) { Object.assign(c, s, { sub: S.h >= 0 ? [s.what, s.cut.length + '프레임'] : S.k === '공격' || S.k === '스킬' ? [s.what] : [] }); c.rest = pose(H, c);
        if (S.h < 0) c.fit = c.real || (s.mount ? flat(big) : level(flat(big), flat(stand(c.i)))); } else c.sub = ['게임에 없는 동작'];
      label(c); }
    if (c.none) continue;
    const t = S.h >= 0 || c === hot ? now(c) : c.rest; let j = c.line.list.findIndex(p => t < p.e); if (j < 0) j = c.line.list.length - 1;
    const p = c.line.list[j], no = nth(c.cut, p, t, j ? c.line.list[j - 1].e : 0); c.pos = j; c.no = no >= 0 ? no : c.no || 0;        // no 지금 몇째 프레임
    let mount = null; if (c.mount) { const M = ride(); if (!M) continue; const k = M.find(c.mount); mount = { hero: M, c: k, f: M.frameAt(k, t) }; }
    let who = [{ hero: H, c: p.c, f: p.f, at: [0, 0, c.up], up: c.up, mount, t: H.fx && (S.h >= 0 || c === hot) ? beat() + (shift.get(key(c)) || 0) : 0 }]; const m = mate(c, H, t); if (m) who.push(m);   // t: 몸에 붙은 이펙트(집정관)는 동작과 따로 돈다
    if (!c.last) who = c.ask ||= who;                        // 빈칸은 처음 시킨 장면이 올 때까지 그것을 기다린다
    if (who.map(u => ready(u) & ready(u.mount)).every(Boolean)) c.last = who; else if (c.last) who = c.last; else continue;      // 아직 안 된 장면이면 앞 장면 그대로
    const face = who.map(u => [u.c, u.f, u.mount?.f, u.hero.fxAt?.(u.t)]).join();
    if (c.was !== p.s) { c.was = p.s; c.el.forEach((u, i) => u.className = i === p.s ? 'on' : ''); }
    if (c.em) { const s = S.run ? '' : `${c.no + 1} / `; if (c.em.textContent !== s) c.em.textContent = s; }
    if (one >= 0) bar(c);
    if (!all && c.face === face) continue;
    c.face = face;
    const x = Math.round(c.x * q), y = Math.round((c.y - view.scrollTop) * q), w = Math.round((c.x + c.w) * q) - x, h = Math.round((c.y + c.h - view.scrollTop) * q) - y,
      [high, far, tip] = c.fit, top = c.row || high, [over, under] = room(), se = Math.sin(el), ce = Math.cos(el),
      px = (c.px ? c.px * q : Math.min(w / (far * 2 + 2), (h - (over + under) * q) / (top * ce + Math.min(far, tip) * deep(se) * se + 4))) * zm, up = (over - under) / 2 * q / px;   // 이름표 자리는 비운다
    const mid = (D[c.i].pair?.at || [0, 0]).map(v => v / 2);       // 짝이 있으면 둘의 가운데를 본다
    P.view({ x, y, w, h, az, el, px, at: [mid[0] - Math.sin(az) * se * up, mid[1] + Math.cos(az) * se * up, top / 2 + ce * up] });
    if (!all) P.wipe(bg);
    P.floor(Math.min(far * 1.8, 80), shade);
    if (who[0].c < 0) continue;
    P.draw(who, { ink: S.l, line: S.o, width: S.w, min: 1.2 * q, inner: .45 * soft, quick: turning && (S.h < 0 || fine < 1) });       // 모두를 돌리는 동안은 선을 가볍게
  }
  feed();
}
// 늘 함께 다니는 짝(렉사르의 미샤): 같은 때에 제 동작을 한다. 끝난 동작 뒤에는 선다
function mate(c, H, t) { const h = D[c.i], M = h.pair && load(h.pair); if (!M) return null;
  const words = [c.k, ...(c.said || [])],
    a = Object.entries(h.pair.play).filter(([k]) => words.some(s => ` ${s} `.includes(` ${k} `))).sort((a, b) => b[0].length - a[0].length)[0];   // 가장 자세한 이름
  let k = a ? M.find(a[1]) : -1; const s = M.find(h.pair.stand);
  if (k < 0 || !M.clip[k].loop && a[0] !== '죽음' && t >= M.clip[k].total) k = s;
  return { hero: M, c: k, f: M.clip[k].loop ? M.frameAt(k, t) : M.frameAt(k, Math.min(t, M.clip[k].total - 1)), at: h.pair.at }; }

// ---- 재생 · 멈춤 · 프레임 넘기기: 보이는 칸이 모두 한 프레임씩. 하나를 크게 보면 막대로도 옮긴다
const seek = $('#seek'), now = c => (beat() + (shift.get(key(c)) || 0)) % c.line.total;
const put = (c, n) => { shift.set(key(c), (c.cut[n].t + .5 - beat() % c.line.total + c.line.total) % c.line.total); c.no = n; };
function run(on) { S.run = on; press(); }
function move(d) { if (S.h < 0) return; if (S.run) run(false); for (const c of cells) if (c.cut) put(c, ((c.no || 0) + d + c.cut.length) % c.cut.length); dirty = true; }
function bar(c) { if (c) { const n = c.cut.length; if (seek.max !== String(n - 1)) seek.max = n - 1; if (seek.value !== String(c.no)) seek.value = c.no; const s = `${c.no + 1} / ${n}`; if ($('#count').textContent !== s) $('#count').textContent = s; }
  $('#reel').hidden = !c; }
const over = () => aim(S.p === 4 ? 0 : 4);                      // 탑뷰 ↔ 3D
$('#over').onclick = over; $('#pause').onclick = () => run(!S.run); $('#back1').onclick = () => move(-1); $('#next1').onclick = () => move(1);
seek.oninput = () => { if (S.run) run(false); if (cells[0]?.cut) put(cells[0], +seek.value); dirty = true; };
// 안쪽 선은 각도마다 나타났다 사라져 깜빡여 보인다 → 돌리는 동안 지웠다가(soft 0) 손을 놓으면 되살린다(1). 한 영웅을 볼 때는 스르르
// fine: 돌릴 때 60fps 를 못 지키는 기기에서만 화소를 줄인다(멈추면 도로 또렷하게)
let prev = 0, step = -1, soft = 1, fine = 1, turning = false, spin = 0, slow = 0;
function tick(t) { requestAnimationFrame(tick);
  const d = t - prev; if (d < 8.4) return;                  // 120Hz 넘는 화면에서는 두세 번에 한 번(60~80fps)
  prev = t; if (S.h < 0 ? hot && !calm : S.run) clock += Math.min(100, d) * S.v * PACE;
  const was = turning; turning = on.size > 0 && moved >= 4 || t < spin; if (was !== turning) { dirty = true; slow = 0; }
  const to = turning ? 0 : 1; if (soft !== to) { soft = S.h < 0 ? to : to ? Math.min(1, soft + d / 160) : Math.max(0, soft - d / 100); dirty = true; }
  if (turning && was && !document.hidden) { slow = Math.max(0, slow + (d > 20 ? 1 : -.25)); if (slow > 8 && fine > .5) { fine = fine > .7 ? .7 : .5; slow = 0; dirty = true; } }
  const s = Math.floor(clock / BEAT); if (s !== step) ahead = true;
  if (s !== step || dirty || some) { step = s; draw(); } }
// 전체 화면: 마우스로 가리키거나 탭 글쇠로 고른 영웅만 처음부터 움직인다
function point(c) { if (S.h >= 0 || c === hot) return; hot?.tag.classList.remove('hot'); hot = c || null; hot?.tag.classList.add('hot'); start(); some = true; }
const under = e => { const b = view.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top + view.scrollTop; return cells.find(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h); };

// ---- 손: 끌기 = 돌리기 · 누르기 = 크게/열기 · 두 번 = 각도 처음 · 두 손가락 = 확대
const on = new Map(); let moved = 0, timer = 0, gap = 0;
const spread = () => { const [a, b] = [...on.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
const zoom = k => { zm = Math.max(.4, Math.min(8, zm * k)); dirty = true; };
function turn(a, b) { az += a; el = Math.max(0, Math.min(Math.PI / 2, el + b)); dirty = true; if (S.p) { S.p = 0; press(); } }
view.addEventListener('pointerdown', e => { if (e.target.closest('a,button') || e.target === view && e.offsetX > view.clientWidth) return;
  if (!on.size) moved = 0; on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size === 2) { gap = spread(); moved = 99; }
  if (e.pointerType === 'mouse') view.setPointerCapture(e.pointerId); });
view.addEventListener('pointercancel', e => on.delete(e.pointerId));
view.addEventListener('pointerleave', () => point(null));
view.addEventListener('pointermove', e => { const was = on.get(e.pointerId); if (!was) { if (e.pointerType === 'mouse') point(under(e)); return; } const x = e.clientX - was[0], y = e.clientY - was[1];
  on.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(x) + Math.abs(y);
  if (on.size > 1) { if (view.style.touchAction === 'none') { const g = spread(); if (gap) zoom(g / gap); gap = g; } return; }
  if (moved >= 4) turn(-x * .01, y * .01); });
view.addEventListener('pointerup', e => { if (S.h < 0) dirty = true; if (!on.delete(e.pointerId) || on.size || moved >= 4) return;
  if ($('#panel').classList.contains('open')) { sheet(false); return; }
  if (timer) { clearTimeout(timer); timer = 0; reset(); dirty = true; return; }
  const c = under(e);
  timer = setTimeout(() => { timer = 0;
    if (one >= 0) { small(); return; }
    if (!c) return;
    if (S.h < 0) { go(c.i); return; }
    back = view.scrollTop; one = c.j; if (S.run) start(); view.scrollTop = 0; show(); }, 230); });         // 멈춰 놓았으면 보던 프레임 그대로 크게
function small() { one = -1; zm = 1; show(); view.scrollTop = back; }
view.addEventListener('scroll', () => dirty = true, { passive: true });
view.addEventListener('wheel', e => { if (full > view.clientHeight + 1) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * .001)); }, { passive: false });   // 넘치면 굴리기
// ---- 글쇠: ← → 앞뒤 프레임(누르고 있으면 계속) · 스페이스 재생·멈춤 · T 탑뷰 · Shift+화살표 돌리기
const TURN = { ArrowLeft: [.15, 0], ArrowRight: [-.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }, STEP = { ArrowLeft: -1, ArrowRight: 1, ',': -1, '.': 1 };
addEventListener('keydown', e => { const t = e.target;
  if (e.ctrlKey || e.altKey || e.metaKey || t === find || t.id === 'pick' || document.getElementById('scrap-quick')) return;
  if (e.shiftKey && TURN[e.key]) { turn(...TURN[e.key]); spin = performance.now() + 200; }
  else if (STEP[e.key] && S.h >= 0) move(STEP[e.key]);
  else if (e.code === 'KeyT') { if (!e.repeat) over(); }
  else if (e.key === ' ' && S.h >= 0 && !/button|^a$/i.test(t.tagName)) { if (!e.repeat) run(!S.run); }
  else return;
  e.preventDefault(); });
addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); });               // 마우스로 누른 단추가 다음 스페이스를 가로채지 않게
addEventListener('keydown', e => { if (e.key === '/' && !/input|select|textarea/i.test(e.target.tagName)) { e.preventDefault(); find.focus(); }
  if (e.key === 'Escape' && !document.getElementById('scrap-quick')) { if ($('#panel').classList.contains('open')) sheet(false); else if (one >= 0) small(); else if (find.value) { find.value = S.q = ''; show(); } } });

// ---- 머리줄
const sheet = open => { $('#panel').classList.toggle('open', open); $('#set').setAttribute('aria-expanded', open); $('#set').setAttribute('aria-pressed', open); };
$('#set').onclick = () => sheet(!$('#panel').classList.contains('open'));
$('#all').onclick = () => go(-1);
const turnTo = d => { let i = D[S.h].form ? family(S.h)[0] : S.h; do i = (i + d + D.length) % D.length; while (D[i].form); go(i, true, one); };      // 앞뒤 영웅(변신은 건너뛴다)
$('#prev').onclick = () => turnTo(-1); $('#next').onclick = () => turnTo(1);
find.oninput = () => { const q = find.value.trim(); if (S.h >= 0) { home = 0; go(-1); } S.q = q; view.scrollTop = 0; show(); };
find.onkeydown = e => { if (e.key !== 'Enter' || e.isComposing || !S.q) return; const h = search(S.q)[0]; if (h) { find.blur(); go(D.indexOf(h)); } };
addEventListener('popstate', () => go(at(new URLSearchParams(location.search).get('hero')), false));
addEventListener('scrap-theme', press);
new ResizeObserver(() => show()).observe(view);
cv.addEventListener('webglcontextlost', e => e.preventDefault());
cv.addEventListener('webglcontextrestored', () => location.reload());

// ---- 시작
say('받는 중…');
fetch('list.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
  D = j.heroes.concat((j.forms || []).map(f => ({ ...f, form: true }))); ver = j.v; count = j.count;     // 변신은 영웅 뒤에 붙여 두고 목록에서는 뺀다
  for (const h of D) if (h.pair) {                                             // 짝이 설 자리만큼 넓게
    for (const f of Object.values(h.slot)) { for (const k of [1, 2]) f[k] = Math.max(f[k], 14) + Math.abs(h.pair.at[0]) / 2; f[3] = Math.max(f[3], 22) + Math.abs(h.pair.at[1]) / 2; } }
  P = new DOT.Painter(cv, { preserveDrawingBuffer: true }); build();
  go(at(new URLSearchParams(location.search).get('hero')), false); requestAnimationFrame(tick);
}).catch(e => { console.error(e); say('자료를 받지 못했습니다. 새로 고쳐 주세요.', true); });
window.dots = { S, go, run, move, set clock(t) { start(); clock = t; dirty = true; }, point: i => point(cells.find(c => c.i === i)), get cells() { return cells; } };       // 시험·사진 찍기용
})();
