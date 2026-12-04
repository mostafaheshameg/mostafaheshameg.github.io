/* mh-digits.js : Arabic/Persian digits and separators typed into number fields become Latin digits.
   Covers inputs and textareas. A field counts as numeric from its own hints (type, inputmode,
   min/max/pattern/data-num) or from a value made only of digits and separators, so a name or a
   note that merely contains Arabic digits is left alone.
   Thousands separators (Latin comma and Arabic ٬) are dropped only when followed by exactly three
   digits: 1,500 -> 1500, while 1,50 is left as typed.
   type=number becomes text+inputmode so the browser keeps what was typed. */
(function () {
  /* Footer: the «الشروط والخصوصية» link on its own line, no underline through the Arabic
     letters (it used to strike through the descenders), with a little air above it. */
  try {
    var st = document.createElement('style');
    st.textContent = '.site-foot,footer.site,footer.site-foot{line-height:1.75}' +
      '.site-foot>*{display:block}' +
      '.site-foot a,footer a[href$="/terms.html"],footer a[href="#/terms"],footer a#ft{text-decoration:none;color:inherit;opacity:.8;display:inline-block;margin:6px 0 2px}';
    (document.head || document.documentElement).appendChild(st);
  } catch (x) {}

  var reDigit = /[٠-٩۰-۹٫٬]/;
  var reShape = /^[\d٠-٩۰-۹.,٫٬+\-\s\/:]*$/;
  var reComma = /[٬,](?=\d{3}(?!\d))/g;
  var SAFE = { text: 1, tel: 1, search: 1, number: 1, "": 1 };

  function typeOf(t) { return (t.getAttribute("type") || "text").toLowerCase(); }

  function isNumeric(t) {
    if (t.tagName !== "TEXTAREA") {
      var ty = typeOf(t);
      if (ty === "number") return true;
      if (!SAFE[ty]) return false;                       /* password, email, url, date, time, ... stay as typed */
    }
    var im = (t.getAttribute("inputmode") || "").toLowerCase();
    if (im === "decimal" || im === "numeric" || im === "tel") return true;
    if (t.hasAttribute("min") || t.hasAttribute("max")) return true;
    if (t.hasAttribute("data-num") || t.hasAttribute("data-nd")) return true;
    if (/\\d|\[0-9\]/.test(t.getAttribute("pattern") || "")) return true;
    return false;
  }

  function toLatin(v) {
    return v.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
            .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }

  function normalize(v) {
    var s = toLatin(v);
    if (reShape.test(s)) s = s.replace(reComma, "");      /* 1,500 -> 1500 ; 1,50 stays */
    return s.replace(/٫/g, ".");
  }

  function fixType(t) {
    if (!t || t.tagName !== "INPUT") return;
    if (typeOf(t) === "number") {
      var v0 = t.value;
      t.setAttribute("type", "text");
      if (!t.getAttribute("inputmode")) t.setAttribute("inputmode", "decimal");
      t.setAttribute("data-nd", "1");
      if (t.value !== v0) t.value = v0;
    }
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === "INPUT") fixType(root);
    var l = root.querySelectorAll("input[type=number]");
    for (var i = 0; i < l.length; i++) fixType(l[i]);
  }

  scan(document);
  try {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) scan(ms[i].addedNodes[j]);
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}

  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA")) return;
    if (t.tagName === "INPUT") {
      var ty = typeOf(t);
      if (ty !== "number" && !SAFE[ty]) return;        /* passwords, emails, urls, dates stay exactly as typed */
    }
    var v = t.value;
    if (!v || (!reDigit.test(v) && v.indexOf(",") < 0)) return;
    var shaped = reShape.test(toLatin(v));
    if (!shaped && !isNumeric(t)) return;
    var n = normalize(v);
    if (n === v) return;
    var p = t.selectionStart;
    t.value = n;
    if (p != null) {
      var d = n.length - v.length;
      try { t.setSelectionRange(Math.max(0, p + d), Math.max(0, p + d)); } catch (x) {}
    }
  }, true);
})();
