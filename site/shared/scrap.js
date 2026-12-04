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
    ['wiki/', '위키', ['wiki', 'herodex', 'encyclopedia', 'maps', 'patchnotes', 'tier'], 'codex', '위키'],
    ['replay/', '리플레이', ['replay'], 'replay', '리플레이'],
    ['library/', '자료실', ['library', 'donut', 'hero3d', 'hots_hero_m3'], 'viewer', '자료실']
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
    [/\/donut\//, 'lib-donut'], [/\/hero3d\//, 'lib-3d'], [/hots_hero_m3/, 'lib-3d']
  ];
  function helpLink() {
    var here = location.pathname;
    if (/\/guide\//.test(here)) return '';
    var at = 'start';
    for (var i = 0; i < HELP.length; i++) if (HELP[i][0].test(here)) { at = HELP[i][1]; break; }
    /* `?p=` 로 보내면 사용법이 **그 화면 단락만** 보여 준다(2026-12-05 사용자 "그 메뉴만을 위해서 그 파츠만 바로") —
       전체는 그 안의 '전체 사용법' 으로. 처음 화면처럼 맞는 단락이 없으면 전체를 연다. */
    return '<a id="scrap-help" href="' + BASE + 'guide/' + (at === 'start' ? '' : '?p=' + at) + '" title="이 화면 사용법" '
         + 'style="text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 9px;font-weight:700;">?</a>';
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
        + (light ? 'background:#e8eef7;border-bottom:2px solid #c8a24b;' : 'background:#0b1526;border-bottom:2px solid #8a6d2f;');
      document.getElementById('scrap-brand').style.color = light ? '#a97e1f' : '#e8c268';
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
      if (hp) hp.style.cssText = 'text-decoration:none;font-size:12px;line-height:1;border-radius:99px;padding:4px 9px;font-weight:700;' + ctl;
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

  window.scrapFeedback = FEEDBACK ? function () {
    var light = cur() === 'light';
    openFeedback(light ? 'background:#ffffff;border:1px solid #cdd9ea;color:#31405a;' : 'background:#132b4d;border:1px solid #233a5c;color:#eaf1fa;', light);
  } : null;
  if (NOBAR) return;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addBar);
  else addBar();
  window.addEventListener('load', addBar);
})();
