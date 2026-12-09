/* 툴팁 미표기 — 게임 자료(XML)에는 있는데 게임 툴팁에는 적히지 않은 효과를 기술·특성 카드에 덧붙인다.
   자료: ../data/tooltip_hidden.json (pipeline/steps/tooltip_hidden.py 가 만든다 — 손으로 고치지 않는다. 고를 것은 그 파일의 PICKS).
   위키 영웅 문서의 카드(#sk-<id> · #tal-<id>)를 찾아 붙이고, #tiphid 로 가면 모음 화면을 #doc 에 그린다.
   위키 index.html 에는 <script src="../shared/tiphid.js" defer> 한 줄만 있으면 된다. tiperr.js 와 같은 꼴, 서로 기대지 않는다. */
(function () {
  "use strict";
  var src = (document.currentScript && document.currentScript.src) || "";
  var url = src ? new URL("../data/tooltip_hidden.json", src).href : "../data/tooltip_hidden.json";
  var autoUrl = src ? new URL("../data/tooltip_hidden_auto.json", src).href : "../data/tooltip_hidden_auto.json";
  var allUrl = src ? new URL("../data/tooltip_hidden_all.json", src).href : "../data/tooltip_hidden_all.json";
  var DATA = null, CARDS = {}, KIND = "", queued = false, AUTO = null, autoReq = null;
  var RAW = null, rawReq = null, SHOWALL = false, WHY = "";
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
      ".tiphid-list .th{border-left:3px solid var(--blue,#2f6fb3);padding-left:10px;margin-top:4px}" +
      ".tiphid-list .th.auto{border-left-color:var(--line,#bbb)}" +
      ".tiphid-list .tg.a{border-style:dashed}" +
      ".tiphid-list .autosec{margin-top:28px;border-top:2px solid var(--line,#ccc);padding-top:6px}" +
      ".tiphid-list .thsw{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}" +
      ".tiphid-list .tg.why{border-color:var(--dim,#999);color:var(--fg,#222)}" +
      ".tiphid-list .tg.ok{border-color:var(--blue,#2f6fb3);color:var(--blue,#2f6fb3);font-weight:600}" +
      ".tiphid-list .rb{margin:10px 0 2px}.tiphid-list .rb>summary{cursor:pointer;font-weight:700;list-style:none}" +
      ".tiphid-list .rb>summary::-webkit-details-marker{display:none}" +
      ".tiphid-list .rb>summary small{font-weight:400;color:var(--dim,#777);margin-left:6px}" +
      ".tiphid-list .rb .tip{font-size:12.5px;color:var(--dim,#777);margin:4px 0 4px 2px;line-height:1.5}" +
      ".tiphid-list .rr{border-left:3px solid var(--line,#bbb);padding:3px 0 3px 10px;margin:4px 0;font-size:13px;line-height:1.55}" +
      ".tiphid-list .rr .src{display:block;overflow-wrap:anywhere}";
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
    doc.innerHTML = html + '<div id="tiphid-auto"></div></div>';
    autoSec();
    document.title = "툴팁 미표기 모음 — HotS 자료 위키";
    var side = document.getElementById("side");
    if (side) side.innerHTML = "";
    document.body.classList.add("no-side");
    window.scrollTo(0, 0);
  }
  /* 자동 감지 · 검토 전 — 전수 조사(hots_xml/tooltip_hidden) 결과. 받는 것은 모음 화면을 열었을 때 한 번만 */
  /* 지속 시간·이동 속도 — '최대' 는 조건이 끝나면 먼저 풀리는 버프(예: 띄워진 동안만 드러냄. 적힌 값은 다른 기술과 함께 쓸 때의 최대치일 수 있다) */
  function durSpeed(c) {
    var v = [];
    if (typeof c["지속 시간"] === "number") v.push("지속 시간 " + (c["최대"] ? "최대 " : "") + num(c["지속 시간"]) + "초" + (c["최대"] ? "(조건이 끝나면 풀림)" : ""));
    else if (c["최대"]) v.push("조건이 이어지는 동안");
    if (typeof c["이동 속도"] === "number") v.push("이동 속도 " + (c["이동 속도"] > 0 ? "+" : "") + num(c["이동 속도"] * 100) + "%");
    return v;
  }
  function autoOne(x) {
    var c = x.c, v = [];
    v = durSpeed(c);
    var path = c["검증"] && c["검증"]["경로"];
    return '<div class="thh">' + esc(c["이름"]) + '<small><a href="#h.' + esc(x.h) + "." + esc(x.k) + '">' +
      (x.k.indexOf("tal-") === 0 ? "특성" : "기술") + ' 카드로 →</a></small></div><div class="th auto"><div>' +
      '<span class="tg k">' + esc(c["갈래"]) + '</span><span class="tg">' + esc(c["누구"]) + '</span><span class="tg a">검토 전</span></div><dl>' +
      (v.length ? "<dt>자료 값</dt><dd>" + esc(v.join(" · ")) + "</dd>" : "") +
      "<dt>툴팁</dt><dd>" + esc(c["툴팁"]) + "</dd>" +
      '<dt>게임 자료</dt><dd class="src">' + esc(path ? path.join(" → ") : (c["출처"] || []).join(", ")) + "</dd></dl></div>";
  }
  function autoSec() {
    var box = document.getElementById("tiphid-auto");
    if (!box) return;
    if (!AUTO) {
      box.innerHTML = '<p class="thl">자동 감지 목록 불러오는 중…</p>';
      if (!autoReq) autoReq = fetch(autoUrl).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      autoReq.then(function (j) { AUTO = j || { "영웅": {} }; autoSec(); });
      return;
    }
    var seen = {}, H = DATA["영웅"], A = AUTO["영웅"] || {}, all = [];
    Object.keys(H).forEach(function (h) { Object.keys(H[h]).forEach(function (k) { H[h][k].forEach(function (c) { seen[c["출처"]] = 1; }); }); });
    Object.keys(A).forEach(function (h) {
      Object.keys(A[h]).forEach(function (k) {
        A[h][k].forEach(function (c) {
          if ((c["출처"] || []).some(function (s) { return seen[s]; })) return;   // 위에 이미 실린 것
          all.push({ h: h, k: k, c: c });
        });
      });
    });
    var show = all.filter(function (x) { return !KIND || x.c["갈래"] === KIND; });
    if (!all.length) { box.innerHTML = ""; return; }
    var by = {}, order = [];
    show.forEach(function (x) { var n = x.c["영웅"] || x.h; if (!by[n]) { by[n] = []; order.push(n); } by[n].push(x); });
    order.sort(function (a, b) { return a.localeCompare(b, "ko"); });
    var tot = AUTO["효과 전체"], raw = AUTO["미표기"];
    var html = '<div class="autosec"><h2 class="sec">자동 감지 · 검토 전 <small>' + (KIND ? show.length + " / " : "") + all.length + "건</small></h2>" +
      (tot ? '<div class="thsw"><button type="button" class="thf' + (SHOWALL ? "" : " on") + '" data-thall="0">걸러 낸 것 ' + all.length + " / " + tot + "</button>" +
        '<button type="button" class="thf' + (SHOWALL ? " on" : "") + '" data-thall="1">거르기 전 전부 ' + raw + " / " + tot + "</button></div>" : "") +
      '<p class="thl">모든 기술·특성의 효과 사슬을 게임 자료(XML, ' + esc(AUTO["판"] || "") + ")에서 끝까지 따라가 툴팁과 맞대어 자동으로 찾은 것입니다. " +
      "앞으로 내려가는 조사와 뒤로 거슬러 오르는 조사가 둘 다 이 기술에 닿고, 한국어·영어 툴팁 어디에도 그 말이 없는 것만 남겼습니다. " +
      "사람이 하나하나 확인한 것은 아니라 잘못 잡힌 것이 섞여 있을 수 있습니다. 패치마다 다시 조사합니다.</p>";
    if (SHOWALL) { box.innerHTML = html + '<div id="tiphid-raw"></div></div>'; rawSec(seen); return; }
    order.forEach(function (n) {
      html += '<h2 class="sec">' + esc(n) + " <small>" + by[n].length + "</small></h2>" + by[n].map(autoOne).join("");
    });
    box.innerHTML = html + "</div>";
  }
  /* 거르기 전 전부 — 툴팁에 안 나오는 효과를 모두, 왜 걸렀는지와 함께. 단추를 눌렀을 때만 받는다(130KB) */
  function rawSec(seen) {
    var box = document.getElementById("tiphid-raw");
    if (!box) return;
    if (!RAW) {
      box.innerHTML = '<p class="thl">거르기 전 목록 불러오는 중…</p>';
      if (!rawReq) rawReq = fetch(allUrl).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      rawReq.then(function (j) { RAW = j || { "목록": [], "단추": {} }; rawSec(seen); });
      return;
    }
    var L = RAW["목록"].map(function (x) {
      var w = x["이유"] === "표시" ? ((x["출처"] || []).some(function (s) { return seen[s]; }) ? "사람이 확인함(위 목록)" : "자동 감지에 실림") : x["이유"];
      return { x: x, w: w, g: w.split(" — ")[0] };
    }).filter(function (o) { return !KIND || o.x["갈래"] === KIND; });
    var cnt = {};
    L.forEach(function (o) { cnt[o.g] = (cnt[o.g] || 0) + 1; });
    if (WHY && !cnt[WHY]) WHY = "";
    var keys = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    var html = '<p class="thl">툴팁에 그 말이 없는 효과 ' + L.length + "건을 거르기 전 그대로 보여 줍니다. 꼬리표는 자동 감지 목록에서 뺀 까닭입니다. " +
      "거르는 기준은 잘못 잡힌 것을 줄이는 쪽이라, 여기에 진짜 숨은 효과가 남아 있을 수 있습니다.</p><div class=\"thfs\">" +
      '<button type="button" class="thf' + (WHY ? "" : " on") + '" data-thwhy="">전체 ' + L.length + "</button>" +
      keys.map(function (k) { return '<button type="button" class="thf' + (WHY === k ? " on" : "") + '" data-thwhy="' + esc(k) + '">' + esc(k) + " " + cnt[k] + "</button>"; }).join("") + "</div>";
    var by = {}, order = [];
    L.forEach(function (o) {
      if (WHY && o.g !== WHY) return;
      var b = o.x["단추"];
      if (!by[b]) { by[b] = []; order.push(b); }
      by[b].push(o);
    });
    var B = RAW["단추"] || {};
    order.sort(function (a, b) {
      var A1 = B[a] || {}, B1 = B[b] || {};
      return (A1["영웅"] || a).localeCompare(B1["영웅"] || b, "ko") || (A1["이름"] || "").localeCompare(B1["이름"] || "", "ko");
    });
    order.forEach(function (b) {
      var m = B[b] || {}, hk = b.split("|");
      html += '<details class="rb"><summary>' + esc(m["영웅"] || hk[0]) + " · " + esc(m["이름"] || hk[1]) + " <small>" + by[b].length + "</small></summary>" +
        '<div class="tip">툴팁: ' + esc(m["툴팁"] || "") + ' <a href="#h.' + esc(hk[0]) + "." + esc(hk[1]) + '">' + (hk[1].indexOf("tal-") === 0 ? "특성" : "기술") + " 카드로 →</a></div>" +
        by[b].map(function (o) {
          var x = o.x, v = durSpeed(x);
          return '<div class="rr"><span class="tg k">' + esc(x["갈래"]) + '</span><span class="tg">' + esc(x["누구"]) + "</span>" +
            '<span class="tg ' + (x["이유"] === "표시" ? "ok" : "why") + '">' + esc(o.w) + "</span>" + (v.length ? " " + esc(v.join(" · ")) : "") +
            '<span class="src">' + esc((x["출처"] || []).join(", ")) + "</span></div>";
        }).join("") + "</details>";
    });
    box.innerHTML = html;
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
      var sw = e.target.closest && e.target.closest("[data-thall],[data-thwhy]");
      if (sw) {
        if (sw.dataset.thall != null) SHOWALL = sw.dataset.thall === "1";
        else WHY = sw.dataset.thwhy;
        autoSec();
        return;
      }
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
