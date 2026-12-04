/* Exercise explanation + silent step-by-step demo ("مش فاهم"). Data-driven from each task. */
(function () {
  "use strict";
  var DEF = { SUM: "بتجمع الأرقام", AVERAGE: "بتجيب المتوسط", MAX: "بتجيب أكبر رقم", MIN: "بتجيب أصغر رقم", COUNT: "بتعدّ الخلايا اللي فيها أرقام", IF: "بتختار نتيجة حسب شرط", COUNTA: "بتعدّ الخلايا اللي مش فاضية", ROUND: "بتقرّب الرقم" };
  var OPS = { "+": "جمع", "-": "طرح", "*": "ضرب", "/": "قسمة", "^": "أُس", "&": "دمج نصوص", ">": "أكبر من", "<": "أصغر من", "=": "يساوي" };
  var gl = null;
  function glosses() {
    if (gl) return gl;
    gl = {};
    try {
      LESSONS.forEach(function (l) {
        var m = /^دالة\s+([A-Z][A-Z0-9.]*)\s*[:：]\s*(.+)$/.exec(l.title);
        if (m) gl[m[1]] = m[2];
      });
    } catch (e) { }
    return gl;
  }
  function E(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function lt(s) { return '<span class="lt" dir="ltr" style="unicode-bidi:isolate;display:inline-block">' + E(s) + "</span>"; }
  function cellList(o, max) {
    var ks = Object.keys(o || {}), out = [];
    ks.slice(0, max || 6).forEach(function (k) { out.push(lt(k) + " = " + lt(o[k])); });
    return out.join("، ") + (ks.length > (max || 6) ? " ..." : "");
  }
  function breakdown(f) {
    var parts = [], g = glosses(), seen = {}, m, re = /([A-Z][A-Z0-9.]*)\(/g;
    while ((m = re.exec(f.toUpperCase()))) {
      var n = m[1];
      if (seen[n]) continue; seen[n] = 1;
      var d = g[n] || DEF[n] || "دالة جاهزة في إكسل";
      parts.push("<b>" + lt(n) + "</b>: " + E(d));
    }
    var rr = /\$?[A-Z]{1,2}\$?\d+:\$?[A-Z]{1,2}\$?\d+/g, rs = f.match(rr) || [];
    rs.filter(function (x, i) { return rs.indexOf(x) === i; }).slice(0, 2).forEach(function (r) {
      var p = r.split(":");
      parts.push(lt(r) + " يعني كل الخلايا من " + lt(p[0]) + " لحد " + lt(p[1]));
    });
    var body = f.replace(/"[^"]*"/g, "");
    var ops = [];
    ["+", "-", "*", "/", "^", "&"].forEach(function (o) { if (body.indexOf(o) >= 0) ops.push(lt(o) + " " + OPS[o]); });
    if (ops.length) parts.push("العلامات: " + ops.join("، "));
    if (/"[^"]*"/.test(f)) parts.push("أي كلام بين علامتي تنصيص بيتكتب زي ما هو");
    return parts;
  }
  function finalSheet(t) {
    var r = {}, k;
    Object.keys(t.setup || {}).forEach(function (x) { r[x] = t.setup[x]; });
    Object.keys(t.ans || {}).forEach(function (x) { r[x] = t.ans[x]; });
    return { raw: r, sheet: FX.makeSheet(r) };
  }
  function explainHtml(t, L) {
    var h = "";
    try {
      if (t.quiz) {
        h = "<b>شرح مبسط:</b> السؤال ده بيختبر فكرة الدرس: " + (L.pts[0] || "");
      } else if (t.ans) {
        var cells = Object.keys(t.ans), lines = [];
        var given = cellList(t.setup, 6);
        if (given) lines.push("اللي عندك: " + given + ".");
        var fl = [];
        cells.forEach(function (c) { var f = t.ans[c], m, re = /([A-Z][A-Z0-9.]*)\(/g, u = f.toUpperCase(); while ((m = re.exec(u))) { if (fl.indexOf(m[1]) < 0) fl.push(m[1]); } });
        lines.push("هتكتب الناتج في الخلية " + cells.slice(0, 3).map(function (c) { return lt(c); }).join("، ") + " بمعادلة (أي معادلة بتبدأ بعلامة =).");
        var g = glosses();
        fl.slice(0, 3).forEach(function (n) { lines.push("<b>" + lt(n) + "</b>: " + E(g[n] || DEF[n] || "دالة جاهزة في إكسل") + "."); });
        if (!fl.length) lines.push("استخدم مراجع الخلايا (زي " + lt("A1") + ") والعلامات (+ - * /) بدل ما تكتب الأرقام بإيدك.");
        lines.push("لو لسه مش واضح، دوس «مش فاهم» تشوف الحل متحرك.");
        h = "<b>شرح مبسط:</b><br>" + lines.join("<br>");
      } else {
        var needs = t.need || {}, ks = Object.keys(needs), ls = [];
        ks.slice(0, 4).forEach(function (c) { ls.push(lt(c) + (needs[c] === "__any__" ? " أي قيمة تكتبها" : " = " + lt(needs[c]))); });
        h = "<b>شرح مبسط:</b> دوس على الخلية، اكتب القيمة في شريط المعادلة، وبعدين دوس «تم»." + (ls.length ? " المطلوب: " + ls.join("، ") + "." : "");
      }
    } catch (e) { h = ""; }
    if (!h) return "";
    return '<div class="xplain" style="margin-top:8px;padding:10px;border-radius:12px;background:#fff;border:1px solid var(--line,#d9e3dc);font-size:13.5px;line-height:1.9">' + h +
      '<div><button class="btn g" id="bdemo" style="margin-top:8px"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1em;height:1em;vertical-align:-.15em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="9"/><path d="M10 8.4l6 3.6-6 3.6z"/></svg> مش فاهم؟ شوف الحل خطوة خطوة</button></div></div>';
  }
  /* ---- demo ---- */
  var timers = [];
  function clearT() { timers.forEach(clearTimeout); timers = []; }
  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function close() { clearT(); var o = document.getElementById("demoov"); if (o) o.remove(); }
  function plan(t) {
    var fs, typed = [];
    if (t.ans) {
      fs = finalSheet(t);
      Object.keys(t.ans).forEach(function (c) { typed.push({ c: c, v: t.ans[c] }); });
    } else {
      var r = {}; Object.keys(t.setup || {}).forEach(function (x) { r[x] = t.setup[x]; });
      fs = { raw: r, sheet: FX.makeSheet(r) };
      Object.keys(t.need || {}).forEach(function (c) {
        var w = t.need[c], sr = (t.setup || {})[c];
        if (sr != null && String(sr).charAt(0) === "=") return;
        var v = w === "__any__" ? "اسمك" : String(w);
        if (sr != null && String(sr) === v) return;
        typed.push({ c: c, v: v });
      });
    }
    return { base: t.setup || {}, typed: typed };
  }
  function openDemo(t, L) {
    close();
    var p = plan(t), cur = {}, i;
    Object.keys(p.base).forEach(function (k) { cur[k] = p.base[k]; });
    var all = {}; Object.keys(cur).forEach(function (k) { all[k] = 1; });
    var full = {}; Object.keys(cur).forEach(function (k) { full[k] = cur[k]; });
    p.typed.forEach(function (x) { full[x.c] = x.v; all[x.c] = 1; });
    var fsh = FX.makeSheet(full), maxC = 3, maxR = 4;
    for (var r = 1; r <= ROWS; r++) for (var c = 0; c < COLS; c++) {
      var a = FX.COLS[c] + r; if (fsh.display(a) !== "" || all[a]) { maxC = Math.max(maxC, c + 1); maxR = Math.max(maxR, r); }
    }
    maxC = Math.min(COLS, maxC + (p.typed.length ? 0 : 0)); maxR = Math.min(ROWS, maxR);
    var o = document.createElement("div"); o.id = "demoov";
    o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:80;display:flex;align-items:center;justify-content:center;padding:12px";
    o.innerHTML = '<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:12px">' +
      '<div class="fbar"><div class="addr" id="dad">A1</div><input id="dfx" dir="ltr" readonly style="text-align:left"></div>' +
      '<div class="gridwrap"><table class="grid" id="dgr"></table></div>' +
      '<div id="dcap" style="margin:10px 0;min-height:48px;padding:10px;border-radius:12px;background:var(--mint,#e8f5ec);font-weight:700;line-height:1.8"></div>' +
      '<div class="row2"><button class="btn g" id="dre">↻ إعادة</button><button class="btn" id="dcl">تمام فهمت</button></div></div>';
    document.body.appendChild(o);
    function draw(sel) {
      var sh = FX.makeSheet(cur), h = '<tr><th class="rn"></th>';
      for (var c = 0; c < maxC; c++) h += "<th>" + FX.COLS[c] + "</th>";
      h += "</tr>";
      for (var r = 1; r <= maxR; r++) {
        h += '<tr><th class="rn">' + r + "</th>";
        for (var c2 = 0; c2 < maxC; c2++) {
          var a = FX.COLS[c2] + r, f = sh.raw(a).charAt(0) === "=";
          h += '<td class="' + (a === sel ? "sel " : "") + (f ? "fx" : "") + '">' + E(sh.display(a)) + "</td>";
        }
        h += "</tr>";
      }
      var dg = document.getElementById("dgr"); if (dg) dg.innerHTML = h;
    }
    function cap(s) { var e = document.getElementById("dcap"); if (e) e.innerHTML = s; }
    function bar(a, v) { var d = document.getElementById("dad"), f = document.getElementById("dfx"); if (d) d.textContent = a; if (f) f.value = v; }
    function play() {
      clearT(); cur = {}; Object.keys(p.base).forEach(function (k) { cur[k] = p.base[k]; });
      draw(""); bar("", "");
      var t0 = 0;
      cap("1) ده الجدول اللي معانا" + (Object.keys(p.base).length ? "، فيه الأرقام جاهزة." : ". هو فاضي ونكتب فيه بنفسنا."));
      t0 = 1800;
      p.typed.forEach(function (x, idx) {
        var st = t0;
        at(st, function () { draw(x.c); bar(x.c, ""); cap((idx + 2) + ") دوس على الخلية <span dir='ltr'>" + E(x.c) + "</span>"); });
        var v = x.v, step = Math.max(35, Math.min(90, 1600 / Math.max(1, v.length)));
        at(st + 1000, function () { cap((idx + 2) + ") اكتب " + (v.charAt(0) === "=" ? "المعادلة (بتبدأ بعلامة =)" : "القيمة") + " في شريط المعادلة"); });
        for (var k = 1; k <= v.length; k++) (function (k) { at(st + 1100 + k * step, function () { bar(x.c, v.slice(0, k)); }); })(k);
        var endT = st + 1100 + v.length * step + 900;
        at(endT, function () {
          cur[x.c] = v; draw(x.c);
          var res = FX.makeSheet(cur).display(x.c);
          cap("دوس Enter (أو «تم»): الناتج في " + "<span dir='ltr'>" + E(x.c) + "</span> بقى <b>" + E(res) + "</b>");
        });
        t0 = endT + 2200;
      });
      if (!p.typed.length) { at(t0, function () { cap("المطلوب هنا إنك تقرا الجدول وتتأكد من القيم."); }); t0 += 2200; }
      at(t0, function () { cap("خلصنا ✓ جرّب دلوقتي بنفسك في التمرين."); });
    }
    document.getElementById("dre").onclick = play;
    document.getElementById("dcl").onclick = close;
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    play();
  }
  function quizDemo(t, L) {
    close();
    var o = document.createElement("div"); o.id = "demoov";
    o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:80;display:flex;align-items:center;justify-content:center;padding:12px";
    o.innerHTML = '<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:14px"><div style="font-weight:800;margin-bottom:8px">' + t.quiz.q + "</div>" +
      t.quiz.opts.map(function (x, i) { return '<div class="qopt" dir="auto" id="dq' + i + '" style="margin:6px 0">' + E(x) + "</div>"; }).join("") +
      '<div id="dcap" style="margin:10px 0;padding:10px;border-radius:12px;background:var(--mint,#e8f5ec);font-weight:700;line-height:1.8">اقرا الاختيارات بتأنّي...</div>' +
      '<div class="row2"><button class="btn" id="dcl">تمام فهمت</button></div></div>';
    document.body.appendChild(o);
    document.getElementById("dcl").onclick = close;
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    at(1800, function () { var e = document.getElementById("dq" + t.quiz.a); if (e) { e.classList.add("on"); } var dc = document.getElementById("dcap"); if (dc) dc.innerHTML = "الإجابة الصح: <b>" + E(t.quiz.opts[t.quiz.a]) + "</b><br><span style='font-weight:400'>فكرة الدرس: " + (L.pts[0] || "") + "</span>"; });
  }
  window.mhExplainHtml = function (t, L) { try { return explainHtml(t, L); } catch (e) { return ""; } };
  window.mhExplainBind = function (t, L) {
    var b = document.getElementById("bdemo"); if (!b) return;
    b.onclick = function () { try { if (t.quiz) quizDemo(t, L); else openDemo(t, L); } catch (e) { } };
  };
})();
