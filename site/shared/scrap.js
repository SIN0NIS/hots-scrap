/* HotS Scrap 공통 계층 — 전역 바 + 테마(scrap.theme, 전 페이지 공유)
   사용: <script src=".../shared/scrap.js" defer></script> 한 줄.
   이 파일을 고치면 이 스크립트를 부르는 모든 페이지에 반영된다. */
(function () {
  var KEY = 'scrap.theme';
  var sc = document.currentScript;
  var BASE = (sc && sc.src) ? sc.src.replace(/shared\/scrap\.js.*$/, '') : '../';
  /* `data-nobar` 로 부르면 바·공통 CSS 없이 건의 창(window.scrapFeedback)만 빌려 준다 — 전역 바가 없는 첫 화면용
     (2026-11-28 점검 요청 26: 첫 화면 건의 단추가 자료실로 넘어간 뒤 창을 띄웠다) */
  var NOBAR = !!(sc && sc.hasAttribute('data-nobar'));
  /* 영어판(2026-11-28) — 말 설정·낱말표 장치는 shared/i18n.js. 모든 화면이 이 스크립트를 부르니 여기서 같이 싣는다 */
  if (!window.scrapLang && !document.querySelector('script[data-scrap-i18n]')) {
    var si = document.createElement('script');
    si.src = BASE + 'shared/i18n.js'; si.setAttribute('data-scrap-i18n', '');
    (document.head || document.documentElement).appendChild(si);
  }
  function langNow() { try { return localStorage.getItem('scrap.lang') === 'en' ? 'en' : 'ko'; } catch (e) { return 'ko'; } }

  /* 공통 CSS 도 여기서 같이 끌어온다 — 앱은 이 스크립트 한 줄만 부르면 된다.
     예전에는 scrap.css 를 <link> 로 부르는 앱이 패치 기록 하나뿐이라,
     공통 계층에 규칙을 넣어도 나머지 네 앱에는 닿지 않았다. */
  if (!NOBAR && !document.querySelector('link[data-scrap-css]')) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = BASE + 'shared/scrap.css';
    l.setAttribute('data-scrap-css', '');
    (document.head || document.documentElement).appendChild(l);
  }

  function cur() {
    var t = null;
    try { t = localStorage.getItem(KEY); } catch (e) {}
    if (!t) t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    return t;
  }

  /* **어느 페이지에서든 네 갈래로 오간다.** 앱마다 머리줄을 따로 두면 하나 늘 때마다
     여러 군데를 고쳐야 한다 — 전역 바가 이미 모든 화면에 깔리니 여기 한 자리에 둔다.
     메인의 큰 타일 넷과 **같은 이름·같은 차례**라 어디 있든 길이 같아 보인다.
     지금 보고 있는 갈래는 눌러도 제자리이므로 글자만 또렷하게 해 둔다. */
  var NAV = [
    ['builds/?ch=live', '특성 찍기', ['builds'], 'talent', '특성'],
    ['wiki/', '위키', ['wiki', 'herodex', 'encyclopedia', 'maps', 'patchnotes'], 'codex', '위키'],
    ['replay/', '리플레이', ['replay'], 'replay', '리플레이'],
    ['library/', '자료실', ['library', 'donut', 'tier', 'dots', 'hero3d', 'hots_hero_m3'], 'viewer', '자료실']   /* 티어표는 2026-12-05 위키에서 자료실로 */
  ];

  function navLinks() {
    var here = location.pathname, out = '';
    for (var i = 0; i < NAV.length; i++) {
      var n = NAV[i], on = false;
      for (var j = 0; j < n[2].length; j++)
        if (here.indexOf('/' + n[2][j] + '/') >= 0) on = true;
      /* 아이콘은 **마스크**로 깐다 — `<img>` 로 넣으면 색이 파일에 박혀 밝기 전환을
         안 따라온다. 마스크면 바탕이 `currentColor` 라 글자와 같은 색으로 움직인다. */
      out += '<a class="scrap-nav' + (on ? ' on' : '') + '" title="' + n[1] + '" href="'
           + (/^https?:/.test(n[0]) ? n[0] : BASE + n[0]) + '">'
           + '<i class="scrap-ic ic-' + n[3] + '" aria-hidden="true"></i>'
           + '<span>' + n[1] + '</span><small class="scrap-nl">' + (n[4] || n[1]) + '</small></a>';
    }
    return '<span id="scrap-nav">' + out + '</span>';
  }

  /* **이 화면의 사용법으로 바로.** 사용법(guide/)은 앱마다 단락이 있어, 보고 있는 화면에 맞는
     단락으로 보낸다. 더 구체적인 것(도감 안의 범위 구경·통계)을 먼저 본다. 사용법 안에서는 안 띄운다. */
  var HELP = [
    [/\/herodex\/shapes/, 'herodex-shapes'], [/\/herodex\/stats/, 'herodex-stats'], [/\/herodex\//, 'herodex'], [/\/wiki\//, 'wiki'],
    [/\/builds\//, 'builds'], [/\/encyclopedia\//, 'ency'], [/\/maps\/book\//, 'maps-book'], [/\/maps\//, 'maps'], [/\/patchnotes\//, 'patch'],
    [/\/tier\//, 'tier'], [/\/replay\//, 'replay'], [/\/library\/maps/, 'lib-maps'], [/\/library\//, 'viewer'],
    [/\/donut\//, 'lib-donut'], [/\/dots\//, 'lib-dots'], [/\/hero3d\//, 'lib-3d'], [/hots_hero_m3/, 'lib-3d']
  ];
  function helpLink() {
    var here = location.pathname;
    if (/\/guide\//.test(here)) return '';
    var at = 'start';
    for (var i = 0; i < HELP.length; i++) if (HELP[i][0].test(here)) { at = HELP[i][1]; break; }
    /* `?p=` 로 보내면 사용법이 **그 화면 단락만** 보여 준다(2026-12-05 사용자 "그 메뉴만을 위해서 그 파츠만 바로") —
       전체는 그 안의 '전체 사용법' 으로. 처음 화면처럼 맞는 단락이 없으면 전체를 연다. */
    return '<a id="scrap-help" href="' + BASE + 'guide/' + (at === 'start' ? '' : '?p=' + at) + '" title="이 화면 간이 메뉴얼 · 사용법" '
         + (at === 'start' ? '' : 'data-q="' + at + '" ')
         + 'style="text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 9px;font-weight:700;">?<span class="scrap-tw" data-no-i18n>' + (langNow() === 'en' ? ' Quick manual' : ' 간이 메뉴얼') + '</span></a>';
  }

  /* **간이 메뉴얼을 그 자리에서**(2026-12-05 사용자 "어떤 페이지에서 상단부에 간이 메뉴얼이 떠야지 바로 눌러서 확인하지") —
     ? 단추를 누르면 다른 화면으로 안 가고 이 화면의 세 걸음 카드를 막대 아래에 띄운다. 카드 글은 사용법(guide/)의
     간이 메뉴얼(#quickList .qc[data-for])을 **누를 때만** 받아 그대로 쓴다(글을 두 군데에 적지 않는다).
     못 받으면 예전처럼 사용법의 그 단락으로 간다. */
  var QMAP = { 'herodex-shapes': ['herodex'], 'herodex-stats': ['herodex'],
               'viewer': ['lib-3d', 'lib-dots', 'lib-maps', 'lib-obs', 'lib-view', 'lib-donut'] };
  var QDOC = null;
  function quickDoc() {
    if (!QDOC) QDOC = fetch(BASE + 'guide/').then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (t) { return new DOMParser().parseFromString(t, 'text/html'); });
    return QDOC;
  }
  var QDICT = null;
  function quickDict() {
    if (langNow() !== 'en') return Promise.resolve(null);
    if (!QDICT) QDICT = fetch(BASE + 'shared/i18n/guide.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return QDICT;
  }
  function closeQuick() {
    var o = document.getElementById('scrap-quick'); if (o) o.remove();
    document.removeEventListener('keydown', quickKey); document.removeEventListener('click', quickOut, true);
  }
  function quickKey(e) { if (e.key === 'Escape') closeQuick(); }
  function quickOut(e) { var o = document.getElementById('scrap-quick'); if (o && !o.contains(e.target) && !(e.target.closest && e.target.closest('#scrap-help'))) closeQuick(); }
  function openQuick(a) {
    if (document.getElementById('scrap-quick')) { closeQuick(); return; }
    var id = a.getAttribute('data-q'), ids = QMAP[id] || [id], light = cur() === 'light';
    Promise.all([quickDoc(), quickDict()]).then(function (res) {
      var doc = res[0], dict = res[1], cards = [];
      ids.forEach(function (i) { var c = doc.querySelector('#quickList .qc[data-for="' + i + '"]'); if (c) cards.push(c); });
      if (!cards.length) throw 0;
      var en = langNow() === 'en';
      var box = document.createElement('div');
      box.id = 'scrap-quick'; box.setAttribute('data-no-i18n', '');
      var bar = document.getElementById('scrap-bar'), top = bar ? Math.max(0, bar.getBoundingClientRect().bottom) + 6 : 46;
      box.style.cssText = 'position:fixed;z-index:100000;right:8px;top:' + top + 'px;width:min(400px,calc(100vw - 16px));'
        + 'max-height:calc(100vh - ' + (top + 12) + 'px);overflow:auto;overscroll-behavior:contain;box-sizing:border-box;'
        + 'border-radius:14px;padding:12px 14px 12px;text-align:left;word-break:keep-all;overflow-wrap:break-word;'
        + 'font:13.5px/1.6 "Noto Sans KR","Malgun Gothic","Segoe UI",sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3);'
        + (light ? 'background:#ffffff;color:#122036;border:1px solid #cdd9ea;' : 'background:#101f38;color:#eaf1fa;border:1px solid #233a5c;');
      var dim = light ? '#5d6d84' : '#8fa2bd', blue = light ? '#1758a8' : '#5aa8ff', line = light ? '#cdd9ea' : '#233a5c';
      var pill = 'display:inline-flex;align-items:center;min-height:32px;box-sizing:border-box;text-decoration:none;font-size:13px;'
        + 'border-radius:999px;padding:3px 13px;margin:0 6px 6px 0;color:' + blue + ';border:1px solid ' + line + ';background:transparent;';
      var h = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">'
        + '<b style="font-size:12px;color:' + dim + ';">' + (en ? 'Quick manual — this screen' : '간이 메뉴얼 — 이 화면') + '</b>'
        + '<button type="button" data-x aria-label="닫기" style="border:0;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer;min-width:32px;min-height:32px;">×</button></div>';
      box.innerHTML = h;
      cards.forEach(function (c, n) {
        c = document.importNode(c, true);
        c.removeAttribute('class');
        c.style.cssText = n ? 'margin-top:10px;padding-top:10px;border-top:1px solid ' + line + ';' : '';
        var t = c.querySelector('h4'); if (t) t.style.cssText = 'margin:0;font-size:15.5px;';
        var w = c.querySelector('.what'); if (w) w.style.cssText = 'margin:2px 0 6px;font-size:13px;color:' + dim + ';';
        var ol = c.querySelector('ol'); if (ol) ol.style.cssText = 'margin:0 0 8px;padding-left:20px;';
        [].forEach.call(c.querySelectorAll('a'), function (l) {
          l.href = new URL(l.getAttribute('href'), BASE + 'guide/').href; l.removeAttribute('class'); l.style.cssText = pill;
        });
        if (dict) {
          var tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), nd;
          while ((nd = tw.nextNode())) { var k = nd.nodeValue.trim(); var v = k && (dict[k] || (window.scrapLang && window.scrapLang.t(k)));
            if (v && v !== k) nd.nodeValue = nd.nodeValue.replace(k, v); }
        }
        box.appendChild(c);
      });
      var f = document.createElement('div');
      f.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid ' + line + ';';
      f.innerHTML = '<a href="' + a.href + '" style="' + pill + '">' + (en ? 'Help for this screen' : '이 화면 사용법 (사진)') + '</a>'
        + '<a href="' + BASE + 'guide/" style="' + pill + 'margin-right:0;">' + (en ? 'Full help' : '전체 사용법') + '</a>';
      box.appendChild(f);
      closeQuick();
      document.body.appendChild(box);
      box.querySelector('[data-x]').onclick = closeQuick;
      document.addEventListener('keydown', quickKey); document.addEventListener('click', quickOut, true);
    }).catch(function () { location.href = a.href; });
  }

  /* **건의함** — 받는 서버(Cloudflare Pages Function /api/feedback)가 있는 곳에서만 보인다.
     hotscrap.com 과 그 미리보기 주소, wrangler 로컬(8788). GitHub Pages 판에는 서버가 없어 숨긴다. */
  var FEEDBACK = /(^|\.)hotscrap\.(com|pages\.dev)$/.test(location.hostname) || location.port === '8788';
  var FB_KINDS = [['idea', '제안'], ['bug', '오류 신고'], ['etc', '기타']];
  var FB_AUTO = true;

  function feedbackLink() {
    return FEEDBACK ? '<button id="scrap-fb" type="button" title="건의함 — 제안·오류 신고" '
      + 'style="border-radius:99px;padding:4px 10px;cursor:pointer;font-size:12px;line-height:1;">'
      + '✉<span class="scrap-tl"> 건의</span></button>' : '';
  }

  function openFeedback(ctl, light) {
    if (document.getElementById('scrap-fb-box')) return;
    var panel = light ? 'background:#ffffff;color:#122036;border:1px solid #cdd9ea;'
                      : 'background:#101f38;color:#eaf1fa;border:1px solid #233a5c;';
    var field = 'width:100%;box-sizing:border-box;margin-top:6px;padding:8px 10px;border-radius:10px;font:13px/1.5 inherit;' + ctl;
    var wrap = document.createElement('div');
    wrap.id = 'scrap-fb-box';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.35);display:flex;'
      + 'align-items:flex-start;justify-content:center;padding:64px 16px 16px;box-sizing:border-box;';
    var kinds = '';
    for (var i = 0; i < FB_KINDS.length; i++)
      kinds += '<label style="margin-right:12px;cursor:pointer;"><input type="radio" name="scrap-fb-kind" value="'
        + FB_KINDS[i][0] + '"' + (i ? '' : ' checked') + '> ' + FB_KINDS[i][1] + '</label>';
    wrap.innerHTML = '<form style="width:100%;max-width:440px;border-radius:16px;padding:18px 18px 16px;'
      + 'box-shadow:0 10px 30px rgba(0,0,0,0.3);font:13px/1.5 Malgun Gothic,Segoe UI,sans-serif;' + panel + '">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;">'
      + '<b style="font-size:16px;">건의함</b>'
      + '<button type="button" data-close style="border:0;background:none;color:inherit;font-size:20px;cursor:pointer;line-height:1;">×</button></div>'
      + '<p style="margin:6px 0 10px;opacity:.75;">고쳤으면 하는 점, 있었으면 하는 기능, 틀린 자료를 알려 주세요. 보낸 내용은 운영자만 봅니다.</p>'
      + '<div>' + kinds + '</div>'
      + '<textarea name="message" rows="6" maxlength="2000" required placeholder="내용 (5자 이상)" style="' + field + 'resize:vertical;"></textarea>'
      + '<input name="contact" maxlength="100" placeholder="답장 받을 곳 (선택 · 디스코드·메일 등)" style="' + field + '">'
      + '<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-top:12px;">'
      + '<button type="submit" style="border-radius:99px;padding:7px 18px;cursor:pointer;font-weight:700;' + ctl + '">보내기</button>'
      + '<span data-msg style="font-size:12px;"></span></div></form>';
    document.body.appendChild(wrap);
    var form = wrap.querySelector('form'), msg = wrap.querySelector('[data-msg]');
    function close() { wrap.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.hasAttribute('data-close')) close(); });
    form.message.focus();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var send = form.querySelector('[type=submit]');
      send.disabled = true;
      msg.textContent = '보내는 중…';
      fetch('/api/feedback', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: (form.querySelector('[name=scrap-fb-kind]:checked') || {}).value,
          message: form.message.value, contact: form.contact.value, website: form.website.value,
          page: location.pathname + location.search })
      }).then(function (r) { return r.json(); }).then(function (r) {
        if (!r.ok) throw new Error(r.error || '보내지 못했어요');
        form.innerHTML = '<b style="font-size:16px;">고마워요!</b><p style="margin:8px 0 12px;">건의가 전달됐어요.</p>'
          + '<button type="button" data-close style="border-radius:99px;padding:7px 18px;cursor:pointer;' + ctl + '">닫기</button>';
      }).catch(function (err) {
        send.disabled = false;
        msg.style.color = '#d9534f';
        msg.textContent = err.message || '보내지 못했어요. 잠시 뒤 다시 해 주세요';
      });
    });
  }

  function addBar() {
    if (document.getElementById('scrap-bar')) return;
    var d = document.createElement('div');
    d.id = 'scrap-bar';
    d.innerHTML = '<a id="scrap-brand" href="' + BASE + '" style="font-weight:600;letter-spacing:0.3px;text-decoration:none;display:inline-flex;align-items:center;gap:6px;"><img id="scrap-logo" src="' + BASE + 'shared/logo_light.svg" alt="" style="height:18px;width:18px;"><span class="scrap-bt"> HotS Scrap</span></a>'
      + navLinks()
      + '<span id="scrap-tools">'
      + feedbackLink()
      + '<button id="scrap-lang" type="button" title="한국어 / English — 모든 화면에 적용" style="border-radius:99px;padding:4px 9px;cursor:pointer;font-size:12px;line-height:1;font-weight:700;">' + (langNow() === 'en' ? 'KO' : 'EN') + '</button>'
      + helpLink()
      + '<button id="scrap-theme-btn" type="button" title="다크/라이트 전환 — 모든 화면에 적용" style="border-radius:99px;padding:4px 10px;cursor:pointer;font-size:12px;line-height:1;">◐</button>'
      + '<a id="scrap-gh" href="https://github.com/SIN0NIS/hots-scrap" target="_blank" rel="noopener" title="GitHub 저장소" style="text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 10px;">🔗</a>'
      + '</span>';
    document.body.prepend(d);

    // 페이지 body 에 패딩이 있으면 바가 안쪽으로 밀리니 음수 마진으로 상쇄한다
    var cs = getComputedStyle(document.body);
    var marginCss = '';
    if (parseFloat(cs.paddingTop) > 0 || parseFloat(cs.paddingLeft) > 0) {
      marginCss = 'margin:-' + cs.paddingTop + ' -' + cs.paddingRight + ' 18px -' + cs.paddingLeft + ';';
    }

    // 배경 워터마크 — 빈 공간에만 은은하게 비치는 큰 로고 (콘텐츠 뒤 z:-1)
    if (!document.getElementById('scrap-wm')) {
      var wm = document.createElement('div');
      wm.id = 'scrap-wm';
      document.body.appendChild(wm);
    }

    // 뒤로가기 — 모든 페이지 우측 하단 (돌아갈 기록이 있을 때만)
    if (!document.getElementById('scrap-back') && history.length > 1) {
      var bk = document.createElement('button');
      bk.id = 'scrap-back';
      bk.type = 'button';
      bk.title = '뒤로가기';
      bk.textContent = '←';
      bk.addEventListener('click', function () { history.back(); });
      document.body.appendChild(bk);
    }

    var btn = document.getElementById('scrap-theme-btn');
    function paint() {
      var light = cur() === 'light';
      document.documentElement.setAttribute('data-theme', cur());
      d.style.cssText = marginCss + 'font:13px/1 "Malgun Gothic","Segoe UI",sans-serif;position:relative;z-index:99999;'
        + (light ? 'background:#e8eef7;color:#122036;border-bottom:2px solid #c8a24b;' : 'background:#0b1526;color:#eaf1fa;border-bottom:2px solid #8a6d2f;');   // 글자색도 여기서 — body 색이 없는 앱(세부 통계)에서 검정이 됐다
      document.getElementById('scrap-brand').style.color = light ? '#8a6414' : '#e8c268';   // #a97e1f 는 이 바탕에서 3.2:1 이었다
      document.getElementById('scrap-logo').src = BASE + 'shared/' + (light ? 'logo.svg' : 'logo_light.svg');
      var ctl = light ? 'background:#ffffff;border:1px solid #cdd9ea;color:#31405a;' : 'background:#132b4d;border:1px solid #233a5c;color:#eaf1fa;';
      btn.style.cssText = 'border-radius:99px;padding:4px 10px;cursor:pointer;font-size:12px;line-height:1;' + ctl;
      document.getElementById('scrap-gh').style.cssText = 'text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 10px;' + ctl;
      var fb = document.getElementById('scrap-fb');
      if (fb) {
        fb.style.cssText = 'border-radius:99px;padding:4px 10px;cursor:pointer;font-size:12px;line-height:1;' + ctl;
        fb.onclick = function () { openFeedback(ctl, light); };
        // 허브(전역 바가 없는 첫 화면)의 건의 단추는 ?feedback=1 로 여기 와서 창을 연다
        // (한 번만 — paint 는 밝기를 바꿀 때마다 다시 돈다)
        if (FB_AUTO && /[?&]feedback=1/.test(location.search)) { FB_AUTO = false; openFeedback(ctl, light); }
      }
      var lb = document.getElementById('scrap-lang');
      if (lb) {
        lb.style.cssText = 'border-radius:99px;padding:4px 9px;cursor:pointer;font-size:12px;line-height:1;font-weight:700;' + ctl;
        lb.onclick = function () { try { localStorage.setItem('scrap.lang', langNow() === 'en' ? 'ko' : 'en'); } catch (e) {} location.reload(); };
      }
      var hp = document.getElementById('scrap-help');
      if (hp) {
        hp.style.cssText = 'text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 9px;font-weight:700;white-space:nowrap;' + ctl;
        if (hp.hasAttribute('data-q')) hp.onclick = function (e) {
          if (e.ctrlKey || e.metaKey || e.shiftKey) return;      // 새 탭으로 열 때는 사용법 화면으로
          e.preventDefault(); openQuick(hp);
        };
      }
      closeQuick();                                              // 밝기를 바꾸면 카드 색이 안 맞는다 — 닫아 둔다
      // 낱말은 따로 싸 둔다 — 좁은 화면에서는 CSS 가 낱말을 접고 ☀/☾ 만 남긴다
      btn.innerHTML = light ? '☀<span class="scrap-tl"> Light</span>' : '☾<span class="scrap-tl"> Dark</span>';
      var wm2 = document.getElementById('scrap-wm');
      if (wm2) wm2.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;'
        + 'background:url(' + BASE + 'shared/' + (light ? 'logo.svg' : 'logo_light.svg') + ') center/72vmin no-repeat;'
        + 'opacity:' + (light ? '0.05' : '0.05') + ';';
      var bk2 = document.getElementById('scrap-back');
      if (bk2) {
        // 페이지가 자기 UI 와 겹치면 body 속성으로 위치를 옮길 수 있다
        var bkBottom = document.body.getAttribute('data-scrap-back-bottom') || '12px';
        var bkRight = document.body.getAttribute('data-scrap-back-right') || '12px';
        bk2.style.cssText = 'position:fixed;right:' + bkRight + ';bottom:' + bkBottom + ';z-index:99998;width:40px;height:40px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.25);' + ctl;
      }
    }
    btn.addEventListener('click', function () {
      var next = cur() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) {}
      paint();
      window.dispatchEvent(new CustomEvent('scrap-theme', { detail: cur() }));
    });
    paint();
  }

  /* 하단에 띄우던 패치 노트 알림(shared/notice.js)은 2026-11-17 뺐다 — 허브 위쪽 '가장 최근 변경사항' 한 줄로 바꿈 */

  /* 짧은 공유 주소 — 이 사이트의 긴 주소(/tier/?t=…)를 서버에 맡기고 /s/<6글자> 를 돌려받는다(cloudflare/lib/short.js).
     서버가 없는 곳(로컬·옛 주소)이나 실패하면 받은 긴 주소를 그대로 돌려준다 — 부르는 쪽은 늘 주소 하나를 받는다. */
  window.scrapShort = function (longUrl) {
    var u;
    try { u = new URL(longUrl, location.href); } catch (e) { return Promise.resolve(longUrl); }
    if (!FEEDBACK || u.origin !== location.origin) return Promise.resolve(longUrl);
    return fetch('/api/short', { method: 'POST', headers: { 'content-type': 'application/json' },
                                 body: JSON.stringify({ path: u.pathname + u.search }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.ok && j.id ? location.origin + '/s/' + j.id : longUrl; })
      .catch(function () { return longUrl; });
  };

  window.scrapFeedback = FEEDBACK ? function () {
    var light = cur() === 'light';
    openFeedback(light ? 'background:#ffffff;border:1px solid #cdd9ea;color:#31405a;' : 'background:#132b4d;border:1px solid #233a5c;color:#eaf1fa;', light);
  } : null;
  if (NOBAR) return;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBar);
  else addBar();
  window.addEventListener('load', addBar);
})();
