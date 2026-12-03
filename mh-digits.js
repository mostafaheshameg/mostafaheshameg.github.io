/* mh-digits.js : Arabic/Persian digits and separators typed into number fields become Latin digits.
   type=number fields become text+inputmode so the browser keeps what was typed. */
(function () {
  var map = {"٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٫":".","،":".","٬":""};
  var re = /[٠-٩۰-۹٫،٬]/g;
  function fix(t) {
    if (!t || t.tagName !== "INPUT") return;
    if ((t.getAttribute("type") || "").toLowerCase() === "number") {
      var v0 = t.value;
      t.setAttribute("type", "text");
      if (!t.getAttribute("inputmode")) t.setAttribute("inputmode", "decimal");
      t.setAttribute("data-nd", "1");
      if (t.value !== v0) t.value = v0;
    }
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === "INPUT") fix(root);
    var l = root.querySelectorAll("input[type=number]");
    for (var i = 0; i < l.length; i++) fix(l[i]);
  }
  scan(document);
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) scan(ms[i].addedNodes[j]);
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || t.tagName !== "INPUT") return;
    var ty = (t.getAttribute("type") || "text").toLowerCase();
    if (ty !== "text" && ty !== "tel" && ty !== "search") return;
    var im = t.getAttribute("inputmode");
    if (im !== "decimal" && im !== "numeric" && im !== "tel") return;
    var v = t.value;
    if (!re.test(v)) { re.lastIndex = 0; return; }
    re.lastIndex = 0;
    var p = t.selectionStart;
    t.value = v.replace(re, function (c) { return map[c]; });
    try { t.setSelectionRange(p, p); } catch (x) {}
  }, true);
})();
