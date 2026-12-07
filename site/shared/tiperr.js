/* 툴팁 오류 예상 — 게임 글(툴팁)에 적힌 숫자와 게임 자료(XML)의 숫자가 다른 기술·특성 카드에 칸을 덧붙인다.
   자료: ../data/tooltip_errors.json (저장소 밖 hots_xml/tooltip_errors/evidence.py 가 만든다 — 손으로 고치지 않는다).
   위키 영웅 문서의 카드(#sk-<id> · #tal-<id>)를 찾아 붙인다. 화면이 다시 그려지면 다시 붙인다.
   #tiperr 로 가면 그 35건만 모은 화면을 #doc 에 그린다(위쪽 갈래 줄에 '툴팁 오류' 링크도 여기서 붙인다).
   위키 index.html 에는 <script src="../shared/tiperr.js" defer> 한 줄만 있으면 된다. */
(function () {
  "use strict";
  var src = (document.currentScript && document.currentScript.src) || "";
  var url = src ? new URL("../data/tooltip_errors.json", src).href : "../data/tooltip_errors.json";
  var DATA = null, CARDS = {}, OPEN = new Set(), queued = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function css() {
    if (document.getElementById("tiperr-css")) return;
    var st = document.createElement("style");
    st.id = "tiperr-css";
    st.textContent =
      "details.tiperr{margin-top:6px;border-left:3px solid var(--warn,#b9770e);padding-left:8px;min-width:0}" +
      ".pick>details.tiperr{grid-column:1 / -1}" +
      "details.tiperr>summary{cursor:pointer;font-size:12.5px;color:var(--warn,#b9770e);font-weight:600;list-style:none;padding:2px 0}" +
      "details.tiperr>summary::-webkit-details-marker{display:none}" +
      "details.tiperr>summary::before{content:'▸ '}details.tiperr[open]>summary::before{content:'▾ '}" +
      "details.tiperr>summary small{font-weight:400;color:var(--dim,#777);margin-left:4px}" +
      ".tiperr .te{margin:6px 0 10px;font-size:13px;line-height:1.55}" +
      ".tiperr .te+.te{border-top:1px dashed var(--line,#ccc);padding-top:8px}" +
      ".tiperr .te dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 10px;margin:0}" +
      ".tiperr .te dt{color:var(--dim,#777);white-space:nowrap}.tiperr .te dd{margin:0;min-width:0}" +
      ".tiperr .te dd.bad{color:var(--bad,#b03a30)}.tiperr .te dd.ok{color:var(--ok,#26693a)}" +
      ".tiperr .tg{display:inline-block;font-size:11.5px;border:1px solid var(--line,#ccc);border-radius:9px;padding:0 7px;margin-right:4px;color:var(--dim,#777)}" +
      ".tiperr .tg.w{border-color:var(--warn,#b9770e);color:var(--warn,#b9770e)}" +
      ".tiperr .ev{margin-top:6px}.tiperr .ev>summary{cursor:pointer;font-size:12.5px;color:var(--dim,#777)}" +
      ".tiperr .ev h6{margin:8px 0 2px;font-size:12px;font-weight:600;color:var(--dim,#777)}" +
      ".tiperr pre{margin:2px 0;padding:6px 8px;background:var(--card2,#f1f1f1);border:1px solid var(--line,#ccc);border-radius:6px;" +
      "font:12px/1.5 Consolas,'D2Coding',monospace;white-space:pre-wrap;word-break:break-all;max-height:220px;overflow:auto;color:var(--fg,#222)}" +
      ".tiperr .fl{font-size:11.5px;color:var(--dim,#777);word-break:break-all;margin-top:4px}" +
      ".tiperr-list .tel{color:var(--dim,#777);margin:4px 0 12px;line-height:1.6}" +
      ".tiperr-list .tefs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}" +
      ".tiperr-list .tef{font:inherit;font-size:13px;cursor:pointer;background:var(--card2,#f1f1f1);color:var(--fg,#222);border:1px solid var(--line,#ccc);border-radius:99px;padding:3px 11px;min-height:30px}" +
      ".tiperr-list .tef.on{border-color:var(--warn,#b9770e);color:var(--warn,#b9770e);font-weight:700}" +
      ".tiperr-list h2.sec small{font-size:13px;font-weight:400;color:var(--dim,#777)}" +
      ".tiperr-list .teh{margin:14px 0 2px;font-size:16px;font-weight:700}" +
      ".tiperr-list .teh small{font-size:12px;font-weight:400;color:var(--dim,#777);margin-left:8px}" +
      ".tiperr-list .te{border-left:3px solid var(--warn,#b9770e);padding-left:10px;margin-top:4px}" +
      ".tiperr-list .te+.teh{margin-top:18px}.tiperr-list .te+.te{border-top:0;padding-top:0}" +
      ".tiperr .foot{font-size:11.5px;color:var(--dim,#777);margin:4px 0 6px}";
    document.head.appendChild(st);
  }
  function one(c) {
    var tags = '<span class="tg w">' + esc(c["갈래"]) + "</span>" +
      (c["확신"] === "추정" ? '<span class="tg w">추정 — 자료 값 미확인</span>' : "") +
      (c["등급"] === "사소" ? '<span class="tg">사소한 차이</span>' : "");
    var ev = '<h6>게임 글 원문 · ' + esc(c["원문"]["키"]) + " (kokr)</h6><pre>" + esc(c["원문"]["한국어"]) + "</pre>";
    if (c["원문"]["영어"]) ev += "<h6>영어판 (enus)</h6><pre>" + esc(c["원문"]["영어"]) + "</pre>";
    if ((c["끊긴 참조"] || []).length) ev += "<h6>끊긴 참조</h6><pre>" + c["끊긴 참조"].map(esc).join("\n") + "</pre>";
    if ((c.xml || []).length) {
      ev += "<h6>게임 자료 (XML)</h6>";
      var last = null;
      c.xml.forEach(function (x) {
        if (x["파일"] !== last) { ev += '<div class="fl">mods/' + esc(x["파일"]) + "</div>"; last = x["파일"]; }
        ev += "<pre>" + esc(x["줄"]) + ":  " + esc(x["글"]) + "</pre>";
      });
    }
    return '<div class="te"><div>' + tags + "</div><dl>" +
      '<dt>툴팁</dt><dd class="bad">' + esc(c["툴팁"]) + "</dd>" +
      '<dt>자료 값</dt><dd class="ok">' + esc(c["실제"]) + "</dd>" +
      "<dt>까닭</dt><dd>" + esc(c["설명"]) + (c["비고"] ? " — " + esc(c["비고"]) : "") + "</dd></dl>" +
      '<details class="ev"><summary>근거 보기 — 원문 · XML 줄</summary>' + ev + "</details></div>";
  }
  function block(key, L) {
    var d = document.createElement("details");
    d.className = "tiperr";
    d.dataset.te = key;
    if (OPEN.has(key)) d.open = true;
    var ko = L.every(function (c) { return c["종류"] === 4; });
    d.innerHTML = "<summary>⚠ 툴팁 오류 예상" + (L.length > 1 ? " " + L.length : "") +
      "<small>" + (ko ? "한국어판 툴팁" : "툴팁") + "과 게임 자료가 다름</small></summary>" + L.map(one).join("") +
      '<div class="foot">게임 글 원문과 게임 자료(XML, ' + esc(DATA["판"]) + ")를 맞대어 찾은 것입니다. 게임 화면에서 직접 확인한 것은 아니어서 ‘예상’입니다.</div>";
    return d;
  }
  function fill() {
    queued = false;
    if (!DATA) return;
    nav();
    if (isList()) { listPage(); return; }
    for (var id in CARDS) {
      var el = document.getElementById(id);
      if (!el || el.querySelector(":scope details.tiperr")) continue;
      var host = el.classList.contains("pick") ? el : (el.lastElementChild || el);
      host.appendChild(block(id, CARDS[id]));
    }
  }
  /* 모음 화면 — #tiperr : 툴팁 오류 예상이 붙은 기술·특성만 한 화면에(영웅별, 갈래로 거르기) */
  var KIND = "";
  function listPage() {
    var doc = document.getElementById("doc");
    if (!doc || doc.querySelector(".tiperr-list")) return;
    var all = [], seen = {}, H = DATA["영웅"];
    Object.keys(H).forEach(function (h) {
      Object.keys(H[h]).forEach(function (k) {
        H[h][k].forEach(function (c) {   // 같은 건이 기술 카드와 특성 카드 두 곳에 붙기도 한다 — 한 번만 세고 자리만 모은다
          var key = h + "|" + c["원문"]["키"] + "|" + c["툴팁"];
          if (!seen[key]) { seen[key] = { h: h, c: c, at: [] }; all.push(seen[key]); }
          seen[key].at.push(k);
        });
      });
    });
    var kinds = {};
    all.forEach(function (x) { kinds[x.c["갈래"]] = (kinds[x.c["갈래"]] || 0) + 1; });
    if (KIND && !kinds[KIND]) KIND = "";
    var show = all.filter(function (x) { return !KIND || x.c["갈래"] === KIND; });
    var by = {}, order = [];
    show.forEach(function (x) { var n = x.c["영웅"] || x.h; if (!by[n]) { by[n] = []; order.push(n); } by[n].push(x); });
    order.sort(function (a, b) { return a.localeCompare(b, "ko"); });
    var btn = function (k, n) {
      return '<button type="button" class="tef' + (KIND === k ? " on" : "") + '" data-tek="' + esc(k) + '">' + esc(k || "전체") + " " + n + "</button>";
    };
    var html = '<div class="tiperr tiperr-list"><h1 class="title">툴팁 오류 예상 모음</h1>' +
      '<p class="tel">게임 안 툴팁에 적힌 숫자와 게임 자료(XML)의 숫자가 다른 기술·특성 ' + all.length + "건입니다. " +
      "게임 글 원문과 게임 자료(" + esc(DATA["판"]) + ")를 맞대어 찾은 것이고, 게임 화면에서 직접 확인한 것은 아니어서 ‘예상’입니다.</p>" +
      '<div class="tefs">' + btn("", all.length) + Object.keys(kinds).map(function (k) { return btn(k, kinds[k]); }).join("") + "</div>";
    order.forEach(function (n) {
      html += '<h2 class="sec">' + esc(n) + " <small>" + by[n].length + "</small></h2>";
      by[n].forEach(function (x) {
        html += '<div class="teh">' + esc(x.c["이름"]) + "<small>" + x.at.map(function (k) {
          return '<a href="#h.' + esc(x.h) + "." + esc(k) + '">' + (k.indexOf("tal-") === 0 ? "특성" : "기술") + " 카드로 →</a>";
        }).join(" · ") + "</small></div>" + one(x.c);
      });
    });
    doc.innerHTML = html + "</div>";
    document.title = "툴팁 오류 예상 모음 — HotS 자료 위키";
    var side = document.getElementById("side");
    if (side) side.innerHTML = "";
    document.body.classList.add("no-side");
    window.scrollTo(0, 0);
  }
  function isList() { return location.hash === "#tiperr"; }
  function nav() {
    var n = document.getElementById("nav");
    if (!n) return;
    var a = n.querySelector("a[data-te-nav]");
    if (!a) {
      a = document.createElement("a");
      a.href = "#tiperr"; a.dataset.teNav = "1"; a.textContent = "툴팁 오류";
      n.appendChild(a);
    }
    var t = document.getElementById("tree");   // 폰에서는 위쪽 갈래 줄이 숨으므로 ☰ 전체 문서 목록에도 넣는다
    if (t && t.children.length && !t.querySelector("a[data-te-nav]")) {
      var ta = document.createElement("a");
      ta.href = "#tiperr"; ta.dataset.teNav = "1"; ta.textContent = "⚠ 툴팁 오류 예상 모음";
      t.appendChild(ta);
    }
    if (isList()) { n.querySelectorAll("a").forEach(function (x) { x.classList.toggle("on", x === a); }); }
    else a.classList.remove("on");
  }
  function queue() { if (!queued) { queued = true; setTimeout(fill, 60); } }

  fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !j["영웅"]) return;
    DATA = j;
    Object.keys(j["영웅"]).forEach(function (h) {
      Object.keys(j["영웅"][h]).forEach(function (k) { CARDS[k] = (CARDS[k] || []).concat(j["영웅"][h][k]); });
    });
    css();
    document.addEventListener("toggle", function (e) {
      var d = e.target;
      if (d && d.dataset && d.dataset.te) { if (d.open) OPEN.add(d.dataset.te); else OPEN.delete(d.dataset.te); }
    }, true);
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-tek]");
      if (!b) return;
      KIND = b.dataset.tek;
      var l = document.querySelector(".tiperr-list");
      if (l) l.classList.remove("tiperr-list");
      listPage();
    });
    window.addEventListener("hashchange", queue);
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    fill();
  }).catch(function () {});
})();
