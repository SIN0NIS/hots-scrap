/* 툴팁 오류 예상 — 게임 글(툴팁)에 적힌 숫자와 게임 자료(XML)의 숫자가 다른 기술·특성 카드에 칸을 덧붙인다.
   자료: ../data/tooltip_errors.json (저장소 밖 hots_xml/tooltip_errors/evidence.py 가 만든다 — 손으로 고치지 않는다).
   위키 영웅 문서의 카드(#sk-<id> · #tal-<id>)를 찾아 붙인다. 화면이 다시 그려지면 다시 붙인다.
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
    for (var id in CARDS) {
      var el = document.getElementById(id);
      if (!el || el.querySelector(":scope details.tiperr")) continue;
      var host = el.classList.contains("pick") ? el : (el.lastElementChild || el);
      host.appendChild(block(id, CARDS[id]));
    }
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
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    fill();
  }).catch(function () {});
})();
