/* HotS Scrap 영어판 — 화면 글자를 낱말표로 바꿔 끼운다(2026-11-28 사용자 "가능한 것 위주로 다 영어 버전도").
   - 말 설정은 사이트 전체 하나: localStorage `scrap.lang` ('ko' | 'en'). 전역 바의 KO/EN 단추가 바꾸고 새로 고친다.
   - 영어일 때만 낱말표를 받는다: shared/i18n/common.json(사이트 공통 + 게임 이름 — 게임의 한국어·영어 글 파일을 짝지은 것)
     + shared/i18n/<화면>.json(그 화면 글자). 화면 이름은 <html data-i18n="hub"> 또는 이 스크립트의 data-page.
   - 글 조각(텍스트 노드)이 낱말표와 **통째로** 같을 때만 바꾼다. 숫자가 든 글은 "{n}" 자리표 규칙으로.
     못 찾은 글은 한국어 그대로 둔다(틀린 영어보다 낫다). 화면이 나중에 그리는 글도 지켜보다가 바꾼다.
   - 앱이 스스로 영어를 갖고 있으면(특성 찍기·번역 도감) `scrapLang.on(fn)` 으로 그 앱의 말 바꾸기를 부른다.
   - 바꾸지 않을 곳: <script>·<style>·<textarea>·<code>, data-no-i18n 이 붙은 곳. */
(function () {
  if (window.scrapLang) return;
  var KEY = 'scrap.lang';
  var sc = document.currentScript;
  var BASE = (sc && sc.src) ? sc.src.replace(/shared\/i18n\.js.*$/, '') : '../';
  function get() { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ko'; } catch (e) { return 'ko'; } }
  var LANG = get();
  var subs = [], READY = false;
  window.scrapLang = {
    get: function () { return LANG; },
    set: function (l) { try { localStorage.setItem(KEY, l === 'en' ? 'en' : 'ko'); } catch (e) {} location.reload(); },
    toggle: function () { this.set(LANG === 'en' ? 'ko' : 'en'); },
    on: function (fn) { subs.push(fn); if (READY) try { fn(LANG); } catch (e) { console.warn(e); } },
    t: function (s) { return (LANG === 'en' && DICT && DICT[s]) || s; }
  };
  if (LANG !== 'en') return;
  document.documentElement.setAttribute('lang', 'en');

  var DICT = null, PATS = [], PATN = {}, SQ = {}, NT = {};
  var NUMG = /-?[0-9][0-9,]*(?:\.[0-9]+)?/g;   // 꼴 바로 찾기의 숫자(NUM 과 같은 모양)
  // 화면 이름 = 사이트 뿌리 다음 첫 폴더(builds/ → builds, 뿌리 → hub). <html data-i18n> 로 바꿀 수 있다
  var rel = location.href.indexOf(BASE) === 0 ? location.href.slice(BASE.length) : location.pathname.replace(/^\//, '');
  var seg = rel.split(/[?#]/)[0].split('/');
  var page = document.documentElement.getAttribute('data-i18n') || (sc && sc.getAttribute('data-page'))
    || (seg.length > 1 ? seg[0] : (/^(index\.html)?$/.test(seg[0]) ? 'hub' : seg[0].replace(/\.html$/, '')));
  var files = ['common'].concat(page ? [page] : []);
  // 범위 그림 설명줄·칸 풀이는 위키와 범위 구경·통계 보기(herodex)가 같은 글을 쓴다 — 한 벌만 둔다
  if (page === 'wiki' || page === 'herodex') files.push('shape');
  var HANGUL = /[가-힣]/;
  var NUM = '(-?[0-9][0-9,]*(?:\\.[0-9]+)?)';

  function squash(x) { return x.replace(/\s+/g, ''); }
  function addDict(d) {
    var own = null;
    for (var k in d) {
      if (k.charAt(0) === '_') continue;
      if (k.charAt(0) === '@') { if (page === 'hero3d' && seg[seg.length - 1].replace(/^[\d-]+_|\.html$/g, '') === k.slice(1)) own = d[k]; continue; }   // 그 영웅만의 스킨 이름
      // 여러 줄 설명은 화면마다 줄바꿈이 빈칸이 되거나 사라진다 — 빈칸을 모두 뺀 꼴로도 찾는다(긴 글만)
      if (k.length > 12 && !/\{[ns]\}/.test(k)) {
        var q = squash(numNorm(k)); if (SQ[q] == null) SQ[q] = d[k];
        if (/[0-9]/.test(q)) { var qt = q.replace(NUMG, '{n}'); if (!NT[qt]) NT[qt] = [q, d[k]]; }
      }
      if (/\{n\}/.test(k) && !/\{s\}/.test(k)) {
        // 숫자 자리만 있는 꼴은 바로 찾기 표로(전장 도감처럼 꼴이 수천 개면 정규식을 하나씩 대 보면 느리다)
        PATN[k] = d[k];
      } else if (/\{[ns]\}/.test(k)) {
        // {n} = 숫자, {s} = 아무 글(그 조각도 낱말표로 한 번 더 옮긴다). 바꿀 글의 {n}·{s} 는 나온 차례대로 채운다
        var kinds = [], rx = '^' + k.split(/(\{[ns]\})/).map(function (p) {
          if (p === '{n}') { kinds.push('n'); return NUM; }
          if (p === '{s}') { kinds.push('s'); return '(.+?)'; }
          return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }).join('') + '$';
        PATS.push([new RegExp(rx), d[k], kinds, k.replace(/\{[ns]\}/g, '').length]);
      } else { DICT[k] = d[k]; var nk = numNorm(k); if (nk !== k && DICT[nk] == null) DICT[nk] = d[k]; }
    }
    if (own) addDict(own);
  }
  // 위키는 숫자에 천 단위 쉼표를 넣어 보인다(3651 → 3,651) — 쉼표를 뺀 꼴로도 찾는다
  function numNorm(x) { return x.replace(/(\d),(?=\d{3}(?!\d))/g, '$1'); }
  /* 낱말표에 문장이 통째로 있는지 — 그대로 → 쉼표 뺀 꼴 → 빈칸 뺀 꼴 → 숫자만 다른 꼴(레벨·판이 달라 수치만 바뀐 설명).
     숫자만 다를 때는 바뀐 숫자가 한국어와 영어에 같은 횟수로 있을 때만 갈아 끼운다(어느 숫자인지 헷갈리면 그만둔다). */
  function find(t) {
    if (DICT[t] != null) return DICT[t];
    var tn = numNorm(t); if (DICT[tn] != null) return DICT[tn];
    if (t.length <= 12) return null;
    var q = squash(tn); if (SQ[q] != null) return SQ[q];
    var hit = NT[q.replace(NUMG, '{n}')]; if (!hit) return null;
    var a = hit[0].match(NUMG) || [], b = q.match(NUMG) || [], map = {}, en = numNorm(hit[1]);
    for (var i = 0; i < a.length; i++) { if (map[a[i]] != null && map[a[i]] !== b[i]) return null; map[a[i]] = b[i]; }
    var cnt = {}, ec = {}, ens = en.match(NUMG) || [], x;
    a.forEach(function (n) { cnt[n] = (cnt[n] || 0) + 1; });
    ens.forEach(function (n) { ec[n] = (ec[n] || 0) + 1; });
    for (x in map) if (map[x] !== x && cnt[x] !== ec[x]) return null;
    return en.replace(NUMG, function (n) { return map[n] != null ? map[n] : n; });
  }
  // '이름 숫자' 꼴(피해량 62 · 지속시간 1.5초) — 이름이 낱말표에 있을 때만
  var UNIT = { '초': 's', '회': '×', '번': '×', '배': '×', '도': '°', '%': '%', '': '' };
  function labelNum(t) {
    var m = /^(.*[가-힣)]) ([+\-−]?[0-9][0-9,./]*)(초|회|번|배|도|%)?$/.exec(t);
    return m && DICT[m[1]] != null ? DICT[m[1]] + ' ' + m[2] + UNIT[m[3] || ''] : null;
  }
  var depth = 0;
  var LOOSE = page === 'replay';                      // 리플레이는 선수 이름(한글)이 글에 섞인다 — 이름은 그대로 두고 나머지를 옮긴다
  var PAIR = page === 'wiki' || page === 'herodex';   // '말티엘 망령의 일격' 처럼 이름 둘을 빈칸으로 이은 글
  function trIn(s, d) { var o = depth; depth = d; try { return tr(s); } finally { depth = o; } }
  function tr(s) {
    if (!s || !HANGUL.test(s)) return null;
    var t = s.replace(/\s+/g, ' ').trim();
    var f = find(t); if (f != null) return s.replace(s.trim(), function () { return f; });
    // 여러 줄 말풍선 — 줄마다
    if (depth < 3 && s.trim().indexOf('\n') > 0) {
      var any = 0, ls = s.split('\n').map(function (x) { if (!HANGUL.test(x)) return x; var y = trIn(x, depth + 1); if (y != null) any++; return y == null ? x : y; });
      if (any) return ls.join('\n');
    }
    // 숫자 자리 꼴: 숫자를 {n} 으로 바꾼 모양이 표에 있으면 숫자를 차례대로 채운다
    var nums = [], tpl = t.replace(NUMG, function (m) { nums.push(m); return '{n}'; });
    if (nums.length && PATN[tpl] != null) { var ni = 0; return s.replace(s.trim(), PATN[tpl].replace(/\{n\}/g, function () { return nums[ni++]; })); }
    for (var i = 0; i < PATS.length; i++) {
      var m = PATS[i][0].exec(t);
      if (m) {
        var P = PATS[i];
        if (LOOSE && P[3] < 4 && t.indexOf(', ') > 0) continue;   // 이름 목록은 아래 ', ' 규칙이 하나씩
        var caps = m.slice(1).map(function (c, ci) {
          if (P[2][ci] !== 's') return c;
          var c2 = c.trim();
          return DICT[c2] != null ? DICT[c2] : (depth < 2 ? (trIn(c2, depth + 1) || c2) : c2);
        });
        var nn = 0, out = P[1].replace(/\{[ns]\}/g, function () { return caps[nn++]; });
        if (P[3] < 4 && !LOOSE && HANGUL.test(out)) continue;   // 글자가 거의 없는 규칙('{s} ({s})')은 다 옮겨질 때만 — 반만 영어인 줄을 막는다
        return s.replace(s.trim(), out);
      }
    }
    var ln = labelNum(t); if (ln != null) return s.replace(s.trim(), function () { return ln; });
    // '가 · 나 · 다' — 조각마다 옮긴다. 한 조각이라도 못 옮기면 통째로 한국어로 둔다(반만 영어인 줄을 만들지 않는다)
    if (depth < 3 && /(^| )[·—→+]( |$)/.test(t)) {
      var ok2 = true, outs = t.split(/((?:^| )[·—→+](?: |$))/).map(function (x, xi) {
        if (xi % 2 || !HANGUL.test(x)) return x;
        var y = trIn(x, depth + 1); if (y == null || (HANGUL.test(y) && !LOOSE)) ok2 = false; return y;
      });
      if (ok2) return s.replace(s.trim(), function () { return outs.join(''); });
    }
    // '이름 (덧말)' — 둘 다 옮길 수 있을 때만
    var pr = depth < 3 && /^([^()]+) ?\(([^()]+)\)$/.exec(t);
    if (pr) {
      var p1 = HANGUL.test(pr[1]) ? trIn(pr[1].trim(), depth + 1) : pr[1].trim(), p2 = HANGUL.test(pr[2]) ? trIn(pr[2], depth + 1) : pr[2];
      if (p1 != null && p2 != null && !HANGUL.test(p1 + p2)) return s.replace(s.trim(), function () { return p1 + ' (' + p2 + ')'; });
    }
    if (PAIR && t.length < 40) {
      for (var sp = t.indexOf(' '); sp > 0; sp = t.indexOf(' ', sp + 1)) {
        var l = t.slice(0, sp), rr = t.slice(sp + 1);
        if ((DICT[l] != null || /^([QWERDZ][12]?|Active [0-9])$/.test(l)) && DICT[rr] != null) { var both = (DICT[l] != null ? DICT[l] : l) + ' ' + DICT[rr]; return s.replace(s.trim(), function () { return both; }); }
      }
    }
    if (depth < 3 && t.indexOf(', ') > 0 && !/[.다]$/.test(t)) {
      var ok3 = true, cs = t.split(/, (?![^()]*\))/).map(function (x) { if (!HANGUL.test(x)) return x; var y = trIn(x, depth + 1); if (y == null || (HANGUL.test(y) && !LOOSE)) ok3 = false; return y; });
      if (ok3 && cs.length > 1) return s.replace(s.trim(), function () { return cs.join(', '); });
    }
    // 이름 목록 — 'A, B, C' · 'A · B' · 'A / B' 는 조각이 모두 낱말표에 있으면 조각마다 옮긴다
    var seps = [', ', ' · ', ' / ', '·'];
    for (var si = 0; si < seps.length; si++) {
      if (t.indexOf(seps[si]) < 0) continue;
      var parts = t.split(seps[si]), all = true;
      for (var pi = 0; pi < parts.length && all; pi++) { var pt = parts[pi].trim(); all = !HANGUL.test(pt) || DICT[pt] != null; }
      if (all) return s.replace(s.trim(), parts.map(function (x) { var y = x.trim(); return DICT[y] != null ? DICT[y] : y; }).join(seps[si]));
    }
    // 끝의 쌍점·화살표·괄호 숫자처럼 흔한 꼬리는 떼고 한 번 더 본다
    var m2 = /^(.*?)(\s*[:：→›▾▴…]+\s*)$/.exec(t);
    if (m2 && DICT[m2[1]] != null) return s.replace(s.trim(), DICT[m2[1]] + m2[2]);
    return null;
  }
  var ORIG = new WeakMap();
  function origText(el) {
    var out = '', tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
    while ((n = tw.nextNode())) out += ORIG.has(n) ? ORIG.get(n) : n.nodeValue;
    return out;
  }
  var SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE|NOSCRIPT)$/;
  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { var v = tr(ORIG.has(root) ? ORIG.get(root) : root.nodeValue); if (v != null) { ORIG.set(root, ORIG.has(root) ? ORIG.get(root) : root.nodeValue); root.nodeValue = v; } return; }
    if (root.nodeType !== 1 || SKIP.test(root.tagName) || (root.closest && root.closest('[data-no-i18n]'))) return;
    for (var a = 0; a < ATTRS.length; a++) {
      var av = root.getAttribute(ATTRS[a]);
      if (av) { var w = tr(av); if (w != null) root.setAttribute(ATTRS[a], w); }
    }
    if (root.tagName === 'INPUT' && /^(button|submit)$/i.test(root.type)) { var bv = tr(root.value); if (bv != null) root.value = bv; }
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return (SKIP.test(n.tagName) || n.hasAttribute('data-no-i18n')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return HANGUL.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      } });
    var list = [], n;
    while ((n = tw.nextNode())) list.push(n);
    // 이미 한 번 바꾼 조각은 처음 글로 다시 맞춘다(낱말표가 늦게 와도 따라잡게)
    list.forEach(function (t) { var o = ORIG.has(t) ? ORIG.get(t) : t.nodeValue, v = tr(o); if (v != null) { ORIG.set(t, o); t.nodeValue = v; } });
    var els = root.querySelectorAll('[title],[placeholder],[aria-label],[alt],input[type=button],input[type=submit]');
    for (var e = 0; e < els.length; e++) {
      var el = els[e];
      for (var b = 0; b < ATTRS.length; b++) {
        var x = el.getAttribute(ATTRS[b]);
        if (x && HANGUL.test(x)) { var y = tr(x); if (y != null) el.setAttribute(ATTRS[b], y); }
      }
      if (el.tagName === 'INPUT' && el.value && HANGUL.test(el.value) && /^(button|submit)$/i.test(el.type)) { var z = tr(el.value); if (z != null) el.value = z; }
    }
  }
  var queue = [], timer = 0, T_ORIG = '', T_SET = null;
  function flush() {
    timer = 0;
    var q = queue; queue = [];
    for (var i = 0; i < q.length; i++) if (q[i].isConnected) walk(q[i]);
    // 탭 제목 — 화면이 새로 매긴 제목이면 그것을, 아니면 처음 제목을 다시 옮긴다(낱말표가 늦게 와도 따라잡게)
    var t = document.title; if (t !== T_SET) T_ORIG = t;
    var tt = tr(T_ORIG); if (tt != null && tt !== t) { T_SET = tt; document.title = tt; }
  }
  function watch() {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'characterData') queue.push(m.target);
        else if (m.type === 'attributes') queue.push(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) queue.push(m.addedNodes[j]);
      }
      if (!timer) timer = setTimeout(flush, 30);
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  Promise.all(files.map(function (f) {
    return fetch(BASE + 'shared/i18n/' + f + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
  })).then(function (ds) {
    DICT = {};
    ds.forEach(addDict);
    PATS.sort(function (x, y) { return y[3] - x[3]; });   // 글자가 많은(구체적인) 규칙부터
    var go = function () {
      blocks(document.body); walk(document.body); flush();
      watch();
      READY = true;
      subs.forEach(function (fn) { try { fn('en'); } catch (e) { console.warn(e); } });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    if (page === 'wiki') { wikiLoad(); window.addEventListener('hashchange', wikiLoad); }
  });

  /* 낱말표를 나중에 더 받는다 — 위키 영웅 문서는 그 영웅 것(평균 70KB)만 열 때 받는다 */
  var LOADED = {};
  function load(name) {
    if (LOADED[name]) return LOADED[name];
    return (LOADED[name] = fetch(BASE + 'shared/i18n/' + name + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; }).then(function (d) {
        addDict(d); PATS.sort(function (x, y) { return y[3] - x[3]; });
        blocks(document.body); walk(document.body); flush();
      }));
  }
  window.scrapLang.load = load;
  function wikiLoad() {
    var h = location.hash, m = /^#h\.([^.]+)/.exec(h);
    if (m) load('wiki/' + decodeURIComponent(m[1]));
    else if (/^#(m\.|maps)/.test(h)) load('wiki/_maps');
    // 시스템 문서 — 이름표는 늘, 본문은 그 문서를 열 때만(문서마다 나눠 둠). 한눈에 보기는 _overview
    load('wiki/s/_names');
    var sm = /^#s\.([^.]+)/.exec(h);
    if (sm) load('wiki/s/' + (sm[1] === '__overview' ? '_overview' : decodeURIComponent(sm[1])));
    else if (/^#(systems|home)?$/.test(h)) load('wiki/s/_overview');
  }
  /* 굵은 숫자처럼 글 조각이 여럿으로 나뉜 문장 — 그 칸의 글 전체가 낱말표에 있으면 통째로 바꾼다(강조는 사라진다) */
  var INLINE = /^(B|STRONG|EM|I|SPAN|SMALL|A|SUB|SUP|MARK|U|BR)$/;
  function blocks(root) {
    if (!root || !root.querySelectorAll) return;
    var els = root.querySelectorAll('p,li,td,dd,div,span');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.firstElementChild || el.closest('[data-no-i18n]')) continue;
      // 안의 것이 모두 글 속 꾸밈(굵게·링크·작은 아이콘)일 때만 — 표·목록 같은 덩어리가 들어 있으면 건드리지 않는다
      var ok = true, ds = el.querySelectorAll('*');
      if (ds.length > 40) continue;
      for (var c = 0; c < ds.length; c++) if (!INLINE.test(ds[c].tagName) && ds[c].tagName !== 'IMG' && ds[c].tagName !== 'SVG' && ds[c].tagName !== 'USE' && ds[c].tagName !== 'PATH') { ok = false; break; }
      if (!ok) continue;
      // 이미 영어로 바꾼 조각은 바꾸기 전 글로 읽는다(링크 속 이름이 먼저 바뀌어도 문장 전체를 맞출 수 있게)
      var t = origText(el).replace(/\s+/g, ' ').trim();
      if (t.length > 6 && HANGUL.test(t)) { var bt = find(t); if (bt != null) el.textContent = bt; }
    }
  }
  var _flush = flush;
  flush = function () { for (var i = 0; i < queue.length; i++) if (queue[i].isConnected && queue[i].nodeType === 1) blocks(queue[i]); _flush(); };
})();
