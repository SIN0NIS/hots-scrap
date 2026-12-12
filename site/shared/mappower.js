/* 강해지는 맵 고유 유닛 — 위키 전장 문서(#m.<전장>)의 '맵 고유 유닛' 절 맨 위에 카드로 붙인다: 시간이 흐르면 무엇이(생명력·일반 공격·기술·지속 시간)
   얼마나 오르고 어디서 멈추는지, 조건(죽음의 광산 해골 0~55개 · 불멸자 남은 생명력 · 저그 % · 금화 …)에 따라 무엇이 달라지는지, 안 오르는 것은 무엇인지.
   이 전장의 핵심이라(2026-12-12 사용자) 그 절을 '전장 목표' 바로 다음으로 올린다. 강해지는 유닛이 없는 전장(블랙하트·하나무라·저주·파멸의 탑)은 '전장 목표 강화' 절을 따로 세운다.
   자료: ../data/map_power.json (pipeline/steps/map_power.py 가 게임 원본에서 만든다 — 손으로 고치지 않는다). 전장 문서를 열 때 한 번만 받는다.
   위키 index.html 에는 <script src="../shared/mappower.js" defer> 한 줄만 있으면 된다. tiperr.js·tiphid.js 와 같은 꼴, 서로 기대지 않는다. */
(function () {
  "use strict";
  var src = (document.currentScript && document.currentScript.src) || "";
  var url = src ? new URL("../data/map_power.json", src).href : "../data/map_power.json";
  var DATA = null, req = null, queued = false, SPY = null, TR = false;
  var T = 15, C = {}, FULL = {}, LATE = {}, STAT = {};      // 보고 있는 시각(분) · 조건 값 · 펼쳐 본 표 · 두 축 표에서 고른 능력치
  var ID = "sec-power", TITLE = "전장 목표 강화", UNITS = /맵 고유 유닛|Map-only Units/;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  /* 100 아래는 소수 한 자리까지, 그 위는 정수로 */
  function num(v) { var d = Math.abs(v) < 100 ? 10 : 1; return (Math.round(v * d) / d).toLocaleString("ko-KR", { maximumFractionDigits: 1 }); }
  function plus(v) { return v > 0 ? "+" + num(v) : v < 0 ? "−" + num(-v) : "0"; }
  function at(r, m) { return r["값"][Math.min(m, r["값"].length - 1)]; }
  function stop(u) { return Math.max.apply(null, u["줄"].map(function (r) { return r["값"].length - 1; })); }
  function mapId() { var m = /^#m\.(.+)$/.exec(decodeURIComponent(location.hash || "")); return m && m[1].indexOf("__") !== 0 ? m[1] : ""; }
  function css() {
    if (document.getElementById("mappower-css")) return;
    var st = document.createElement("style");
    st.id = "mappower-css";
    st.textContent =
      "#sec-power,.mpw,.mpw-h{clear:both;min-width:0}.mpw p{margin:0 0 6px}" +
      ".mpw .mpt{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;border:1px solid var(--line);border-radius:var(--r,8px);background:var(--card2);padding:8px 12px;margin:10px 0 14px;font-size:14px;position:sticky;top:var(--mptop,60px);z-index:5;box-shadow:0 2px 8px rgba(0,0,0,.12)}" +
      ".mpw .mpt label{display:flex;align-items:center;gap:8px;flex:1 1 260px;min-width:0}" +
      ".mpw .mpt .k{color:var(--dim);white-space:nowrap}.mpw .mpt input[type=range]{flex:1 1 90px;min-width:0;accent-color:var(--blue)}" +
      ".mpw .mpt output{font-weight:700;min-width:3.4em;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}" +
      ".mpw .mpq{display:flex;flex-wrap:wrap;gap:4px}" +
      ".mpw .mpb{font:inherit;font-size:13px;cursor:pointer;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:99px;padding:3px 11px;min-height:30px}" +
      ".mpw .mpb.on{border-color:var(--blue);color:var(--blue);font-weight:700}" +
      ".mpw .mpu{margin:18px 0 22px}.mpw .mpu>h3{font-size:17px;font-weight:800;margin:0 0 6px}" +
      ".mpw .mpc{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}" +
      ".mpw .mpc span{font-size:12px;border:1px solid var(--line);border-radius:99px;padding:0 9px;background:var(--card2);color:var(--dim)}" +
      ".mpw .mpc .up{border-color:var(--blue);color:var(--blue);font-weight:700;background:none}" +
      ".mpw table.t th.n{font-family:inherit}.mpw table.t td small{display:block;font-size:11.5px;color:var(--dim);font-family:var(--f-body,inherit);font-weight:400}" +
      ".mpw table.t td.n small{font-variant-numeric:tabular-nums}" +
      ".mpw table.t .now{background:var(--blue-soft)}.mpw table.t td.hi{font-weight:700;color:var(--blue)}" +
      ".mpw table.t td:first-child{min-width:0}.mpw .mpl td:first-child{min-width:8em}.mpw .mpl td:first-child b{font-weight:700}" +
      ".mpw .mps{font-size:13px;margin:4px 0 0}.mpw .mps b{font-weight:700}" +
      ".mpw .mpn{font-size:13px;color:var(--dim);margin:4px 0}" +
      ".mpw .mpg{margin:18px 0 6px}.mpw .mpg td{cursor:default}.mpw .mpg th.on{color:var(--blue)}.mpw .mpg .mpq{margin:0 0 6px}" +
      ".mpw table.t td.pin{outline:2px solid var(--blue);outline-offset:-2px;font-weight:700;color:var(--blue)}" +
      ".mpw .mpcond table.t th:first-child,.mpw .mpcond table.t td:first-child{position:sticky;left:0;z-index:1;background:var(--card);white-space:nowrap}.mpw .mpcond table.t th:first-child{background:var(--card2)}.mpw .mpcond table.t .now td:first-child{background:linear-gradient(var(--blue-soft),var(--blue-soft)),var(--card);font-weight:700}" +
      ".mpw .mpa{border-top:1px dashed var(--line);padding-top:10px}" +
      ".mpw ul.mpk{margin:4px 0 8px;padding-left:1.2em;font-size:14px}" +
      ".mpw .mpcond{border-left:3px solid var(--blue);padding-left:12px;margin:14px 0}" +
      "@media (max-width:560px){.mpw .mpt{padding:4px 10px;gap:0 10px}.mpw .mpt .mpq{display:none}.mpw .mpt label{min-height:34px}.mpw .mpg table.t{font-size:13px}.mpw .mpg table.t th,.mpw .mpg table.t td{padding:5px}.mpw table.t th,.mpw table.t td{padding:5px 7px}.mpw .mpcond{padding-left:8px}.mpw .mpl td:first-child{min-width:6.5em}}";
    document.head.appendChild(st);
    /* 막대가 붙는 자리 = 위 검은 줄의 실제 높이(영어판은 메뉴가 길어 두 줄이 된다) */
    var bar = document.getElementById("bar"), fit = function () { document.documentElement.style.setProperty("--mptop", Math.round(bar.getBoundingClientRect().height) + "px"); };
    if (bar) { fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(bar); else window.addEventListener("resize", fit); }
  }
  function tbl(head, rows, cls) {
    return '<div class="tbl"><table class="t ' + (cls || "") + '"><thead><tr>' + head.map(function (h, i) { return "<th" + (i ? ' class="n"' : "") + ">" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }
  function unitOf(r, v) { return num(v) + (r["단위"] || ""); }
  function cond(id, u) {
    var c = u["조건"];
    if (!c) return null;
    var v = C[id] == null ? c["처음"] : C[id], i = c["점"].indexOf(v);
    return { c: c, v: v, x: c["배"][i < 0 ? c["점"].length - 1 : i] };
  }
  /* 지금 값 — 처음(0분) · 고른 시각 · (조건이 있으면) 조건까지 */
  function live(id, u) {
    var k = cond(id, u), head = ["능력치", "기본(0분)", T + "분"];
    if (k) head.push(T + "분 · " + k.c["짧게"] + " " + k.v + k.c["단위"]);
    return tbl(head, u["줄"].map(function (r, i) {
      var a = at(r, 0), b = at(r, T), on = k && k.c["줄"].indexOf(i) >= 0, e = on ? b * k.x : b;
      return "<tr><td><b>" + esc(r["이름"]) + "</b>" + (r["말"] ? "<small>" + esc(r["말"]) + "</small>" : "") + '</td><td class="n">' + unitOf(r, a) +
        '</td><td class="n' + (k ? "" : " hi") + '">' + unitOf(r, b) + "<small>" + (r["오름"] ? plus(b - a) : "그대로") + "</small></td>" +
        (k ? '<td class="n' + (on ? " hi" : "") + '">' + unitOf(r, e) + "<small>" + (on ? "×" + k.x.toFixed(2) : "그대로") + "</small></td>" : "") + "</tr>";
    }), "mpl");
  }
  /* 분마다 얼마씩 — 같은 값이 이어지는 구간끼리 묶는다 */
  function steps(r) {
    var v = r["값"], out = [], s = 0;
    for (var m = 1; m < v.length; m++) {
      var d = v[m] - v[m - 1], nx = m + 1 < v.length ? v[m + 1] - v[m] : null;
      if (nx === null || Math.abs(nx - d) > 0.03) { out.push(s + "~" + m + "분 " + plus(Math.round(d * 10) / 10)); s = m; }
    }
    return out;
  }
  function minutes(id, n, u) {
    var end = stop(u), ms = [], key = id + n;
    for (var m = 0; m <= end; m += 5) ms.push(m);
    if (ms[ms.length - 1] !== end) ms.push(end);
    var late = ms.filter(function (x) { return x > 30; }), show = LATE[key] || late.length < 3 ? ms : ms.filter(function (x) { return x <= 30; });
    var h = tbl(["시각"].concat(u["줄"].map(function (r) { return r["이름"]; })), show.map(function (m, i) {
      return '<tr class="' + (m === T ? "now" : "") + '"><td>' + m + "분" + "</td>" + u["줄"].map(function (r) {
        var v = at(r, m), p = i ? at(r, show[i - 1]) : v;
        return '<td class="n">' + unitOf(r, v) + (i ? "<small>" + (r["오름"] ? plus(v - at(r, 0)) + " / " + plus(v - p) : "그대로") + "</small>" : "") + "</td>";
      }).join("") + "</tr>";
    }));
    if (late.length >= 3) h += '<button type="button" class="mpb" data-mplate="' + esc(key) + '">' + (LATE[key] ? "30분까지만 보기" : "35분부터 60분까지도 보기") + "</button>";
    return '<p class="mpn">작은 글씨: 기본(0분)보다 / 바로 윗줄보다' + (u["조건"] ? " · " + esc(u["조건"]["이름"]) + "은 셈하지 않은 값" : "") + "</p>" + h +
      '<p class="mps"><b>1분마다 오르는 값</b></p><ul class="mpk">' + u["줄"].filter(function (r) { return r["오름"]; }).map(function (r) {
        return "<li><b>" + esc(r["이름"]) + "</b> <span>" + steps(r).map(esc).join("</span> · <span>") + "</span></li>";
      }).join("") + "</ul>";
  }
  function condTable(id, u) {
    var k = cond(id, u);
    if (!k || k.c["줄"].length < 2) return "";
    var c = k.c, all = FULL[id] || c["간격"] === 1, P = c["점"], rows = [];
    P.forEach(function (p, i) {
      if (!all && i % c["간격"] && p !== k.v) return;
      rows.push('<tr class="' + (p === k.v ? "now" : "") + '"><td>' + p + c["단위"] + '</td><td class="n">' + (c["단위"] === "%" ? Math.round(c["배"][i] * 100) + "%" : "×" + c["배"][i].toFixed(2)) + "</td>" +
        c["줄"].map(function (j) { var r = u["줄"][j]; return '<td class="n">' + unitOf(r, at(r, T) * c["배"][i]) + "</td>"; }).join("") + "</tr>");
    });
    return "<h3>" + esc(c["제목"]) + '</h3><p class="mpn">' + T + "분에 나왔을 때의 값입니다. 위에서 시각을 바꾸면 같이 바뀝니다.</p>" +
      tbl([c["머리"], c["배이름"]].concat(c["줄"].map(function (j) { return u["줄"][j]["이름"]; })), rows) + more(id, c, P, all);
  }
  /* 조건 × 시각 — 고른 능력치 하나를 두 축으로(해골 몇 개면 몇 분에 얼마인가) */
  function grid(id, u) {
    var k = cond(id, u);
    if (!k) return "";
    var c = k.c, P = c["점"], all = FULL[id] || c["간격"] === 1, L = c["줄"], j = L.indexOf(STAT[id]) >= 0 ? STAT[id] : L[0], r = u["줄"][j], end = stop(u), ms = [], rows = [];
    for (var m = 0; m <= Math.min(end, 30); m += 5) ms.push(m);
    if (ms[ms.length - 1] !== end) ms.push(end);
    var col = Math.min(T, end);
    P.forEach(function (p, i) {
      if (!all && i % c["간격"] && p !== k.v) return;
      rows.push('<tr class="' + (p === k.v ? "now" : "") + '"><td>' + p + c["단위"] + "</td>" + ms.map(function (x) {
        return '<td class="n' + (x === col ? p === k.v ? " pin" : " now" : "") + '">' + unitOf(r, at(r, x) * c["배"][i]) + "</td>";
      }).join("") + "</tr>");
    });
    return "<h3>" + esc(c["함께"]) + "</h3>" +
      (L.length > 1 ? '<div class="mpq">' + L.map(function (x) { return '<button type="button" class="mpb' + (x === j ? " on" : "") + '" data-mpstat="' + x + '" aria-pressed="' + (x === j) + '">' + esc(u["줄"][x]["이름"]) + "</button>"; }).join("") + "</div>" : "") +
      '<p class="mpn"><b>' + esc(r["이름"]) + "</b>" + (r["말"] ? " — <span>" + esc(r["말"]) + "</span>" : "") + "</p>" +
      tbl([c["머리"]].concat(ms.map(function (x) { return x + "분" + (x === end && end < 59 ? "부터" : ""); })), rows) + more(id, c, P, all);
  }
  function more(id, c, P, all) {
    var d = P[1] - P[0];
    return c["간격"] > 1 ? '<button type="button" class="mpb" data-mpfull="' + esc(id) + '">' + (all ? c["간격"] * d + c["단위"] + "씩 보기" : d + c["단위"] + "씩 모두 보기") + "</button>" : "";
  }
  function chips(u) {
    var up = [], seen = {}, end = stop(u);
    u["줄"].forEach(function (r) { var n = r["이름"].split(" — ")[0]; if (r["오름"] && !r["합"] && !seen[n]) { seen[n] = 1; up.push('<span class="up">▲ ' + esc(n) + "</span>"); } });
    return '<div class="mpc">' + up.join("") + "<span>" + (end >= 59 ? "60분까지 계속 오름" : end + "분에서 멈춤") + "</span></div>";
  }
  function keep(L) { return L && L.length ? '<p class="mps"><b>늘 그대로인 것</b></p><ul class="mpk">' + L.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; }
  function bar(id, m) {
    if (!m["목표"].length) return "";
    var u = m["목표"][0], k = cond(id, u), h = '<div class="mpt"><label><span class="k">경기 시각</span><input type="range" min="0" max="60" step="1" value="' + T + '" data-mpt="1" aria-label="경기 시각(분)"><output>' + T + "분</output></label>" +
      '<span class="mpq">' + [5, 10, 15, 20, 25, 30].map(function (x) { return '<button type="button" class="mpb' + (x === T ? " on" : "") + '" data-mpq="' + x + '">' + x + "분</button>"; }).join("") + "</span>";
    if (k) {
      var P = k.c["점"];
      h += '<label><span class="k">' + esc(k.c["이름"]) + '</span><input type="range" min="' + P[0] + '" max="' + P[P.length - 1] + '" step="' + (P[1] - P[0]) + '" value="' + k.v + '" data-mpcnd="1" aria-label="' + esc(k.c["이름"]) + '"><output>' + k.v + k.c["단위"] + "</output></label>";
    }
    return h + "</div>";
  }
  function body(id, m) {
    var h = m["요약"].map(function (s) { return "<p>" + esc(s) + "</p>"; }).join("") + bar(id, m);
    m["목표"].forEach(function (u, i) {
      h += '<div class="mpu"><h3>' + esc(u["이름"]) + "</h3>" + chips(u) + '<p class="mpn">' + esc(u["언제"]) + '</p><div data-mplive="' + i + '">' + live(id, u) + "</div>" +
        (u["조건"] ? '<div class="mpcond"><div data-mpct="' + i + '">' + condTable(id, u) + '</div><div class="mpg" data-mpgrid="' + i + '">' + grid(id, u) + "</div></div>" : "") + keep(u["그대로"]) +
        '<details class="more"' + (i || u["조건"] ? "" : " open") + "><summary>시각마다 보기</summary><div data-mpmin=\"" + i + '">' + minutes(id, i, u) + "</div></details></div>";
    });
    h += keep(m["그대로"]);
    (m["표"] || []).forEach(function (t) {
      h += '<div class="mpu"><h3>' + esc(t["제목"]) + "</h3>" + tbl(t["머리"], t["줄"].map(function (r) {
        return "<tr>" + r.map(function (c, i) { return "<td" + (i ? ' class="n"' : "") + ">" + esc(c) + "</td>"; }).join("") + "</tr>";
      })) + (t["말"] ? '<p class="mpn">' + esc(t["말"]) + "</p>" : "") + "</div>";
    });
    if (m["덧"]) h += '<p class="mps"><b>알아 둘 것</b></p><ul class="mpk">' + m["덧"].map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    return h + '<p class="mpn">시각은 문이 열린 때(0:00)부터 셉니다. 히오스 ' + esc(DATA["판"]) + " 게임 자료에서 읽은 값이며, 방어력은 셈하지 않았습니다.</p>";
  }
  /* 시각·조건을 바꾸면 숫자 칸만 다시 그린다(막대를 쥔 채로) */
  function redraw() {
    var id = mapId(), box = document.querySelector("#doc .mpw"), m = DATA && DATA["전장"][id];
    if (!box || !m) return;
    var q = function (a, f) { box.querySelectorAll("[" + a + "]").forEach(function (e) { e.innerHTML = f(m["목표"][+e.getAttribute(a)], +e.getAttribute(a)); }); };
    q("data-mplive", function (u) { return live(id, u); });
    q("data-mpct", function (u) { return condTable(id, u); });
    q("data-mpgrid", function (u) { return grid(id, u); });
    q("data-mpmin", function (u, i) { return minutes(id, i, u); });
    var t = box.querySelector("[data-mpt]"), c = box.querySelector("[data-mpcnd]");
    if (t) { t.value = T; t.parentNode.querySelector("output").textContent = T + "분"; }
    if (c) { var k = cond(id, m["목표"][0]); c.value = k.v; c.parentNode.querySelector("output").textContent = k.v + k.c["단위"]; }
    box.querySelectorAll("[data-mpq]").forEach(function (b) { b.classList.toggle("on", +b.dataset.mpq === T); });
  }
  /* 절 하나(제목과 그 아래 것들) — 다음 제목 앞까지 */
  function part(h) {
    var L = [h], e = h.nextSibling;
    while (e && !(e.nodeType === 1 && e.matches("h2.sec, .clear"))) { L.push(e); e = e.nextSibling; }
    return L;
  }
  /* 목차에서도 '전장 목표' 다음 줄로 */
  function lift(ol, id) {
    var a = ol && ol.querySelector('[data-go="sec1"]'), b = ol && ol.querySelector('[data-go="' + id + '"]');
    if (a && b && a.closest("li").nextElementSibling !== b.closest("li")) a.closest("li").after(b.closest("li"));
  }
  function go() { var el = document.getElementById(ID); if (el) el.scrollIntoView({ block: "start" }); }
  function entry(ol) {           // 목차 두 곳(본문 위 · 왼쪽)에 한 줄 — '전장 목표' 다음
    if (!ol || ol.querySelector('[data-go="' + ID + '"]')) return;
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.dataset.go = ID; b.textContent = TITLE; b.addEventListener("click", go);
    li.appendChild(b);
    var first = ol.querySelector('[data-go="sec1"]');
    if (first && /^전장 목표$|Objective/.test(first.textContent.trim())) first.closest("li").after(li); else ol.prepend(li);
  }
  function spy(h) {
    if (SPY) SPY.disconnect();
    if (!window.IntersectionObserver) return;
    SPY = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) document.querySelectorAll("#side [data-go]").forEach(function (b) { b.classList.toggle("on", b.dataset.go === ID); });
    }, { rootMargin: "-10% 0px -70% 0px" });
    SPY.observe(h);
  }
  function fill() {
    queued = false;
    var id = mapId(), doc = document.getElementById("doc");
    if (!id || !doc) return;
    if (!DATA) {
      if (!req) req = fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j["전장"]) { DATA = j; css(); fill(); } }).catch(function () {});
      return;
    }
    var m = DATA["전장"][id], secs = [].slice.call(doc.querySelectorAll("h2.sec[id]"));
    if (!m || !secs.length) return;
    var isGoal = /전장 목표|Objective/.test(secs[0].textContent), uni = m["목표"].length ? secs.filter(function (h) { return UNITS.test(h.textContent); })[0] : null;
    if (!doc.querySelector(".mpw")) {
      var h = uni, d = document.createElement("div");
      d.className = "mpw"; d.innerHTML = body(id, m);
      if (uni) {
        if (isGoal && secs[1] && secs[1] !== uni) secs[1].before.apply(secs[1], part(uni));
        uni.classList.add("mpw-h"); uni.after(d);
        d.insertAdjacentHTML("beforeend", '<p class="mpn mpa">아래 표에는 이 맵의 나머지 유닛까지 모두 있습니다. 숫자는 시작 값(0분)이고, 시간이 흐르며 세지는 값은 위에 있습니다.</p>');
      } else {
        h = document.createElement("h2");
        h.className = "sec"; h.id = ID; h.innerHTML = '<span class="no"></span>' + TITLE;
        var before = isGoal ? secs[1] : secs[0];
        if (before) before.before(h, d); else doc.append(h, d);
        spy(h);
      }
      doc.querySelectorAll("h2.sec .no").forEach(function (e, i) { e.textContent = (i + 1) + "."; });
      if (!TR && window.scrapLang) { TR = true; window.scrapLang.on(function (l) { if (l === "en") window.scrapLang.load("mappower"); }); }   // 영어판 낱말표는 이 절을 처음 그릴 때만
    }
    [doc.querySelector("nav.toc ol"), document.querySelector("#side ol")].forEach(function (ol) { if (!uni) entry(ol); else if (isGoal) lift(ol, uni.id); });
  }
  function queue() { if (!queued) { queued = true; setTimeout(fill, 60); } }

  document.addEventListener("input", function (e) {
    var d = e.target && e.target.dataset;
    if (!d) return;
    if (d.mpt) { T = +e.target.value; redraw(); }
    else if (d.mpcnd) { C[mapId()] = +e.target.value; redraw(); }
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".mpw .mpb");
    if (!b) return;
    if (b.dataset.mpq) T = +b.dataset.mpq;
    else if (b.dataset.mpstat) STAT[mapId()] = +b.dataset.mpstat;
    else if (b.dataset.mpfull) FULL[b.dataset.mpfull] = !FULL[b.dataset.mpfull];
    else if (b.dataset.mplate) LATE[b.dataset.mplate] = !LATE[b.dataset.mplate];
    redraw();
  });
  window.addEventListener("hashchange", queue);
  new MutationObserver(function () { if (mapId()) queue(); }).observe(document.body, { childList: true, subtree: true });
  fill();
})();
