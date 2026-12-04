(function () {
  "use strict";
  var SEL = "#fin,input[id^=xf],input.xwrite,input.rwrite";
  var KEY = "mh_excel_kb", on = localStorage.getItem(KEY) !== "sys";
  var page = "num", cur = null, box = null, pad = 0;
  var P = {
    num: [["7","8","9","+","-"],["4","5","6","*","/"],["1","2","3","^","%"],["0",".",",","(",")"],["=",":",";","$","&"]],
    sym: [["=","+","-","*","/"],["^","%","(",")",","],[";",":",".","$","&"],["@","#","!","{","}"],["[","]","'","\"","_"],["<",">","<=",">=","<>"]],
    en: [list("QWERTYUIOP"), list("ASDFGHJKL"), list("ZXCVBNM")],
    ar: [list("ضصثقفغعهخحج"), list("شسيبلاتنمكط"), list("ئءؤرلاىةوزظد")]
  };
  function list(s) { return s.split(""); }
  var FN = ["SUM","AVERAGE","IF","COUNT","COUNTA","MAX","MIN","ROUND","SUMIF","COUNTIF","AVERAGEIF","SUMIFS","COUNTIFS","VLOOKUP","HLOOKUP","XLOOKUP","INDEX","MATCH","AND","OR","NOT","IFERROR","LEFT","RIGHT","MID","LEN","UPPER","LOWER","TRIM","CONCAT","TEXTJOIN","TODAY","NOW","DATE","YEAR","MONTH","DAY","ABS","MOD","INT","SQRT","POWER","PRODUCT","MEDIAN","LARGE","SMALL","RANK","UNIQUE","SORT","FILTER"];
  var TABS = [["num","123"],["en","A-Z"],["sym","رموز"],["ar","عربي"],["fn","دوال"]];
  var css = ".mhkb{position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#e9eeeb;border-top:1px solid #b9c7be;padding:4px 4px calc(4px + env(safe-area-inset-bottom));direction:ltr;box-shadow:0 -4px 14px rgba(0,0,0,.12);user-select:none;-webkit-user-select:none;touch-action:manipulation}" +
    ".mhkb .tabs{display:flex;gap:4px;margin-bottom:4px}.mhkb .tabs button{flex:1;padding:4px 0;border:0;border-radius:7px;background:#d3ddd7;font:700 12px inherit;color:#244}.mhkb .tabs button.on{background:#0f7b43;color:#fff}" +
    ".mhkb .r{display:flex;gap:4px;margin-bottom:3px;justify-content:center}.mhkb .k{flex:1;min-width:0;height:34px;border:0;border-radius:7px;background:#fff;font:600 16px system-ui,sans-serif;color:#123;box-shadow:0 1px 0 #aab;padding:0}.mhkb .k:active{background:#cfe9da}" +
    ".mhkb .k.fnk{font-size:12px;height:36px;flex:0 0 calc(25% - 3px);margin:0}.mhkb .fns{display:flex;flex-wrap:wrap;gap:4px;max-height:132px;overflow:auto;margin-bottom:4px}.mhkb .k.ar{font-family:inherit}" +
    ".mhkb .k.act{background:#c8d3cc}.mhkb .k.ent{background:#0f7b43;color:#fff;flex:1.4}.mhkb .k.sp{flex:3}.mhkb .k.sys{flex:1.3;font-size:13px}.mhkb .h{display:flex;justify-content:space-between;font:12px system-ui;color:#456;margin:0 4px 3px}" +
    ".mhkbtog{position:fixed;right:10px;bottom:10px;z-index:10001;border:0;border-radius:20px;background:#0f7b43;color:#fff;padding:8px 14px;font:700 13px system-ui;box-shadow:0 2px 8px rgba(0,0,0,.25);display:none}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  function btn(t, cls, fn) {
    var b = document.createElement("button"); b.type = "button"; b.setAttribute("dir", "ltr"); b.style.unicodeBidi = "isolate"; b.className = "k " + (cls || ""); b.textContent = t;
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    b.addEventListener("click", function (e) { e.preventDefault(); fn(); if (cur) cur.focus({ preventScroll: true }); });
    return b;
  }
  function ins(t) {
    if (!cur) return;
    var s = cur.selectionStart == null ? cur.value.length : cur.selectionStart, e = cur.selectionEnd == null ? s : cur.selectionEnd;
    cur.value = cur.value.slice(0, s) + t + cur.value.slice(e);
    var p = s + t.length; try { cur.setSelectionRange(p, p); } catch (x) {}
    cur.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function del() {
    if (!cur) return;
    var s = cur.selectionStart || 0, e = cur.selectionEnd || 0;
    if (s === e) { if (!s) return; s--; }
    cur.value = cur.value.slice(0, s) + cur.value.slice(e);
    try { cur.setSelectionRange(s, s); } catch (x) {}
    cur.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function move(d) { if (!cur) return; var p = Math.max(0, Math.min(cur.value.length, (cur.selectionStart || 0) + d)); try { cur.setSelectionRange(p, p); } catch (x) {} }
  function enter() {
    if (!cur) return;
    ["keydown", "keypress", "keyup"].forEach(function (t) { cur.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })); });
    cur.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function build() {
    if (!box) { box = document.createElement("div"); box.className = "mhkb"; box.id = "mhkb"; box.setAttribute("dir", "ltr"); document.body.appendChild(box); }
    box.innerHTML = "";
    var tabs = document.createElement("div"); tabs.className = "tabs";
    TABS.forEach(function (t) { var b = btn(t[1], "", function () { page = t[0]; build(); }); b.className = (t[0] === page ? "on" : ""); b.style.cssText = ""; tabs.appendChild(b); });
    box.appendChild(tabs);
    if (page === "fn") {
      var w = document.createElement("div"); w.className = "fns";
      FN.forEach(function (n) { var b = btn(n, "fnk", function () { ins(n + "("); }); w.appendChild(b); });
      box.appendChild(w);
    } else {
      P[page].forEach(function (row) {
        var r = document.createElement("div"); r.className = "r";
        row.forEach(function (c) { r.appendChild(btn(c, page === "ar" ? "ar" : "", function () { ins(c); })); });
        box.appendChild(r);
      });
    }
    var last = document.createElement("div"); last.className = "r";
    var _sysB = btn("نظام", "sys act", function () { setOn(false); }); _sysB.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.05em;height:1.05em;vertical-align:-.2em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="2" y="7" width="20" height="11" rx="2"/><path d="M6 11h.01M10 11h.01M14 11h.01M18 11h.01M6 14h.01M18 14h.01M9 14h6"/></svg> نظام'; _sysB.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;padding:0 3px;font-size:12px'; last.appendChild(_sysB);
    last.appendChild(btn("◀", "act", function () { move(-1); }));
    last.appendChild(btn("▶", "act", function () { move(1); }));
    last.appendChild(btn("مسافة", "sp", function () { ins(" "); }));
    last.appendChild(btn("⌫", "act", del));
    last.appendChild(btn("مسح", "act", function () { if (cur) { cur.value = ""; cur.dispatchEvent(new Event("input", { bubbles: true })); } }));
    last.appendChild(btn("↵", "ent", enter));
    box.appendChild(last);
    layout();
  }
  function layout() {
    if (!box || box.style.display === "none") return;
    pad = box.offsetHeight; document.body.style.paddingBottom = (pad + 8) + "px";
  }
  var tog = document.createElement("button"); tog.className = "mhkbtog"; tog.type = "button"; tog.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.05em;height:1.05em;vertical-align:-.2em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="2" y="7" width="20" height="11" rx="2"/><path d="M6 11h.01M10 11h.01M14 11h.01M18 11h.01M6 14h.01M18 14h.01M9 14h6"/></svg> كيبورد إكسل';
  tog.onclick = function () { setOn(true); if (cur) cur.focus(); };
  document.body.appendChild(tog);
  function show() { if (!box) build(); box.style.display = ""; tog.style.display = "none"; layout(); }
  function hide() { if (box) box.style.display = "none"; document.body.style.paddingBottom = ""; pad = 0; }
  function setOn(v) {
    on = v; localStorage.setItem(KEY, v ? "ex" : "sys");
    [].forEach.call(document.querySelectorAll(SEL), function (i) { i.setAttribute("inputmode", v ? "none" : "text"); });
    if (v) { if (cur) { show(); } } else { hide(); tog.style.display = cur ? "block" : "none"; if (cur) { var c = cur; c.blur(); setTimeout(function () { c.focus(); }, 30); } }
  }
  document.addEventListener("focusin", function (e) {
    var t = e.target;
    if (t.matches && t.matches(SEL)) {
      cur = t; t.setAttribute("inputmode", on ? "none" : "text"); t.setAttribute("dir", "ltr");
      if (on) { show(); setTimeout(function () { try { var rc = t.getBoundingClientRect(), room = innerHeight - pad; if (rc.bottom > room - 6 || rc.top < 0) window.scrollBy(0, rc.top - Math.max(60, room * 0.2)); } catch (x) {} }, 50); } else tog.style.display = "block";
    }
  });
  document.addEventListener("focusout", function () {
    setTimeout(function () {
      var a = document.activeElement;
      if (!(a && a.matches && a.matches(SEL))) { cur = null; hide(); tog.style.display = "none"; }
    }, 150);
  });
  function armEl(i) { i.setAttribute("inputmode", on ? "none" : "text"); }
  function arm(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SEL)) armEl(root);
    [].forEach.call(root.querySelectorAll(SEL), armEl);
  }
  arm(document.documentElement);
  if (window.MutationObserver) {
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { [].forEach.call(m.addedNodes, arm); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  window.MHKB = { setOn: setOn, state: function () { return { on: on, page: page, cur: !!cur, h: pad }; } };
})();
