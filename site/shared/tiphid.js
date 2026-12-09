/* 툴팁 미표기 — 게임 자료(XML)에는 있는데 게임 툴팁에는 적히지 않은 효과를 기술·특성 카드에 덧붙인다.
   자료: ../data/tooltip_hidden.json (pipeline/steps/tooltip_hidden.py 가 만든다 — 손으로 고치지 않는다. 고를 것은 그 파일의 PICKS).
   위키 영웅 문서의 카드(#sk-<id> · #tal-<id>)를 찾아 붙이고, #tiphid 로 가면 모음 화면을 #doc 에 그린다.
   위키 index.html 에는 <script src="../shared/tiphid.js" defer> 한 줄만 있으면 된다. tiperr.js 와 같은 꼴, 서로 기대지 않는다. */
(function () {
  "use strict";
  var src = (document.currentScript && document.currentScript.src) || "";
  var url = src ? new URL("../data/tooltip_hidden.json", src).href : "../data/tooltip_hidden.json";
  var DATA = null, CARDS = {}, KIND = "", queued = false;
  var UNIT = { "지속 시간": "초", "주기": "초", "거리": "", "속도": "" };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function num(v) { return typeof v === "number" ? String(Math.round(v * 1000) / 1000) : String(v); }
  function css() {
    if (document.getElementById("tiphid-css")) return;
    var st = document.createElement("style");
    st.id = "tiphid-css";
    st.textContent =
      "details.tiphid{margin-top:6px;border-left:3px solid var(--blue,#2f6fb3);padding-left:8px;min-width:0}" +
      ".pick>details.tiphid{grid-column:1 / -1}" +
      "details.tiphid>summary{cursor:pointer;font-size:12.5px;color:var(--blue,#2f6fb3);font-weight:600;list-style:none;padding:2px 0}" +
      "details.tiphid>summary::-webkit-details-marker{display:none}" +
      "details.tiphid>summary::before{content:'▸ '}details.tiphid[open]>summary::before{content:'▾ '}" +
      "details.tiphid>summary small{font-weight:400;color:var(--dim,#777);margin-left:4px}" +
      ".tiphid .th{margin:6px 0 10px;font-size:13px;line-height:1.55}" +
      ".tiphid .th+.th{border-top:1px dashed var(--line,#ccc);padding-top:8px}" +
      ".tiphid .th dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 10px;margin:4px 0 0}" +
      ".tiphid .th dt{color:var(--dim,#777);white-space:nowrap}.tiphid .th dd{margin:0;min-width:0;overflow-wrap:anywhere}" +
      ".tiphid .th .what{font-weight:600}" +
      ".tiphid .tg{display:inline-block;font-size:11.5px;border:1px solid var(--line,#ccc);border-radius:9px;padding:0 7px;margin-right:4px;color:var(--dim,#777)}" +
      ".tiphid .tg.k{border-color:var(--blue,#2f6fb3);color:var(--blue,#2f6fb3)}" +
      ".tiphid .src{font-family:Consolas,'D2Coding',monospace;font-size:11.5px;color:var(--dim,#777)}" +
      ".tiphid .foot{font-size:11.5px;color:var(--dim,#777);margin:4px 0 6px}" +
      ".tiphid-list .thl{color:var(--dim,#777);margin:4px 0 12px;line-height:1.6}" +
      ".tiphid-list .thfs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}" +
      ".tiphid-list .thf{font:inherit;font-size:13px;cursor:pointer;background:var(--card2,#f1f1f1);color:var(--fg,#222);border:1px solid var(--line,#ccc);border-radius:99px;padding:3px 11px;min-height:30px}" +
      ".tiphid-list .thf.on{border-color:var(--blue,#2f6fb3);color:var(--blue,#2f6fb3);font-weight:700}" +
      ".tiphid-list h2.sec small{font-size:13px;font-weight:400;color:var(--dim,#777)}" +
      ".tiphid-list .thh{margin:14px 0 2px;font-size:16px;font-weight:700}" +
      ".tiphid-list .thh small{font-size:12px;font-weight:400;color:var(--dim,#777);margin-left:8px}" +
      ".tiphid-list .th{border-left:3px solid var(--blue,#2f6fb3);padding-left:10px;margin-top:4px}";
    document.head.appendChild(st);
  }
  function vals(c) {
    var v = c["자료"] || {};
    return Object.keys(v).map(function (k) { return k + " " + num(v[k]) + (typeof v[k] === "number" && UNIT[k] ? UNIT[k] : ""); }).join(" · ");
  }
  function one(c, withTip) {
    var tags = '<span class="tg k">' + esc(c["갈래"]) + "</span>" +
      (c["확신"] === "추정" ? '<span class="tg">추정 — 누구에게 걸리는지는 자료 이름으로 짐작</span>' : "");
    return '<div class="th"><div>' + tags + '</div><div class="what">' + esc(c["설명"]) + "</div><dl>" +
      (vals(c) ? "<dt>자료 값</dt><dd>" + esc(vals(c)) + "</dd>" : "") +
      (withTip ? "<dt>툴팁</dt><dd>" + esc(c["툴팁"]) + "</dd>" : "") +
      '<dt>게임 자료</dt><dd class="src">' + esc(c["출처"]) + "</dd></dl></div>";
  }
  function block(key, L) {
    var d = document.createElement("details");
    d.className = "tiphid";
    d.innerHTML = "<summary>ⓘ 툴팁에 없는 효과" + (L.length > 1 ? " " + L.length : "") + "<small>게임 자료에는 있음</small></summary>" +
      L.map(function (c) { return one(c, false); }).join("") +
      '<div class="foot">게임 자료(XML, ' + esc(DATA["판"]) + ')에는 있는데 툴팁에 안 적힌 효과입니다. 게임 화면에서 직접 확인한 것은 아닙니다. · <a href="#tiphid">툴팁 미표기 모음 →</a></div>';
    return d;
  }
  function isList() { return location.hash === "#tiphid"; }
  function fill() {
    queued = false;
    if (!DATA) return;
    nav();
    if (isList()) { listPage(); return; }
    for (var id in CARDS) {
      var el = document.getElementById(id);
      if (!el || el.querySelector(":scope details.tiphid")) continue;
      var host = el.classList.contains("pick") ? el : (el.lastElementChild || el);
      host.appendChild(block(id, CARDS[id]));
    }
  }
  /* 모음 화면 — #tiphid : 영웅별, 갈래로 거르기 */
  function listPage() {
    var doc = document.getElementById("doc");
    if (!doc || doc.querySelector(".tiphid-list")) return;
    var all = [], H = DATA["영웅"];
    Object.keys(H).forEach(function (h) {
      Object.keys(H[h]).forEach(function (k) { H[h][k].forEach(function (c) { all.push({ h: h, k: k, c: c }); }); });
    });
    var kinds = {};
    all.forEach(function (x) { kinds[x.c["갈래"]] = (kinds[x.c["갈래"]] || 0) + 1; });
    if (KIND && !kinds[KIND]) KIND = "";
    var show = all.filter(function (x) { return !KIND || x.c["갈래"] === KIND; });
    var by = {}, order = [];
    show.forEach(function (x) { var n = x.c["영웅"] || x.h; if (!by[n]) { by[n] = []; order.push(n); } by[n].push(x); });
    order.sort(function (a, b) { return a.localeCompare(b, "ko"); });
    var btn = function (k, n) {
      return '<button type="button" class="thf' + (KIND === k ? " on" : "") + '" data-thk="' + esc(k) + '">' + esc(k || "전체") + " " + n + "</button>";
    };
    var html = '<div class="tiphid tiphid-list"><h1 class="title">툴팁 미표기 모음</h1>' +
      '<p class="thl">게임 자료(XML, ' + esc(DATA["판"]) + ")에는 있는데 게임 안 툴팁에는 적히지 않은 효과 " + all.length + "건입니다. " +
      "짧은 저지 불가·무적, 대상 드러냄, 아주 짧은 기절처럼 툴팁이 말하지 않는 것들입니다. 자동으로 찾은 후보를 사람이 골라 실었고, " +
      "게임 화면에서 직접 확인한 것은 아닙니다. ‘추정’ 은 효과는 자료에 있지만 누구에게 언제 걸리는지를 자료 이름으로 짐작한 것입니다. " +
      '숫자가 틀린 툴팁은 <a href="#tiperr">툴팁 오류 예상 모음</a>에 따로 있습니다.</p>' +
      '<div class="thfs">' + btn("", all.length) + Object.keys(kinds).map(function (k) { return btn(k, kinds[k]); }).join("") + "</div>";
    order.forEach(function (n) {
      html += '<h2 class="sec">' + esc(n) + " <small>" + by[n].length + "</small></h2>";
      by[n].forEach(function (x) {
        html += '<div class="thh">' + esc(x.c["이름"]) + '<small><a href="#h.' + esc(x.h) + "." + esc(x.k) + '">' +
          (x.k.indexOf("tal-") === 0 ? "특성" : "기술") + " 카드로 →</a></small></div>" + one(x.c, true);
      });
    });
    doc.innerHTML = html + "</div>";
    document.title = "툴팁 미표기 모음 — HotS 자료 위키";
    var side = document.getElementById("side");
    if (side) side.innerHTML = "";
    document.body.classList.add("no-side");
    window.scrollTo(0, 0);
  }
  function nav() {
    var n = document.getElementById("nav");
    if (!n) return;
    var a = n.querySelector("a[data-th-nav]");
    if (!a) {
      a = document.createElement("a");
      a.href = "#tiphid"; a.dataset.thNav = "1"; a.textContent = "툴팁 미표기";
      n.appendChild(a);
    }
    var te = n.querySelector("a[data-te-nav]");   // '툴팁 오류' 다음 자리에(어느 쪽이 먼저 받든)
    if (te && te.nextSibling !== a) te.after(a);
    var t = document.getElementById("tree");   // 폰에서는 위쪽 갈래 줄이 숨으므로 ☰ 전체 문서 목록에도 넣는다
    if (t && t.children.length && !t.querySelector("a[data-th-nav]")) {
      var ta = document.createElement("a");
      ta.href = "#tiphid"; ta.dataset.thNav = "1"; ta.textContent = "ⓘ 툴팁 미표기 모음";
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
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-thk]");
      if (!b) return;
      KIND = b.dataset.thk;
      var l = document.querySelector(".tiphid-list");
      if (l) l.classList.remove("tiphid-list");
      listPage();
    });
    window.addEventListener("hashchange", queue);
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    fill();
  }).catch(function () {});
})();
