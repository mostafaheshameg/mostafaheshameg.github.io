/* Math and trigonometry extensions for the Excel engine. */
(function (root) {
  "use strict";
  var FX = root.FX || (typeof module !== "undefined" && module.exports && require("./fx.js"));
  var H = FX.H, num = H.num, ERR = H.ERR, flat = H.flat, isErr = H.isErr;
  function n1(f, dom) {
    return function (a) { var v = num(a[0]); if (isErr(v)) return v; var r = f(v); return (r !== r || !isFinite(r)) ? ERR(dom || "#NUM!") : r; };
  }
  function fact(n) { var r = 1; for (var i = 2; i <= n; i++) r *= i; return r; }
  function gcd2(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
  function ints(a, min) { var out = []; for (var i = 0; i < a.length; i++) { var v = a[i]; if (v && v.list) { for (var j = 0; j < v.list.length; j++) out.push(v.list[j]); } else { var n = num(v); if (isErr(n)) return n; out.push(n); } } for (var k = 0; k < out.length; k++) { if (out[k] < 0) return ERR("#NUM!"); out[k] = Math.floor(out[k]); } return out; }
  function sig(x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }
  function two(a, f) { var x = num(a[0]), y = num(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; return f(x, y); }
  var roman = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  function pairs(a) { var x = a[0] && a[0].list, y = a[1] && a[1].list; if (!x || !y) return ERR("#VALUE!"); if (x.length !== y.length) return ERR("#N/A"); return [x, y]; }
  var D = {
    SIN: n1(Math.sin), COS: n1(Math.cos), TAN: n1(Math.tan),
    ASIN: n1(function (v) { return v < -1 || v > 1 ? NaN : Math.asin(v); }),
    ACOS: n1(function (v) { return v < -1 || v > 1 ? NaN : Math.acos(v); }),
    ATAN: n1(Math.atan),
    ATAN2: function (a) { return two(a, function (x, y) { return x === 0 && y === 0 ? ERR("#DIV/0!") : Math.atan2(y, x); }); },
    SINH: n1(function (v) { return (Math.exp(v) - Math.exp(-v)) / 2; }),
    COSH: n1(function (v) { return (Math.exp(v) + Math.exp(-v)) / 2; }),
    TANH: n1(function (v) { var e = Math.exp(2 * v); return v > 20 ? 1 : v < -20 ? -1 : (e - 1) / (e + 1); }),
    ASINH: n1(function (v) { return Math.log(v + Math.sqrt(v * v + 1)); }),
    ACOSH: n1(function (v) { return v < 1 ? NaN : Math.log(v + Math.sqrt(v * v - 1)); }),
    ATANH: n1(function (v) { return Math.abs(v) >= 1 ? NaN : 0.5 * Math.log((1 + v) / (1 - v)); }),
    COT: n1(function (v) { return v === 0 ? NaN : 1 / Math.tan(v); }, "#DIV/0!"),
    COTH: n1(function (v) { return v === 0 ? NaN : (Math.exp(2 * v) + 1) / (Math.exp(2 * v) - 1); }, "#DIV/0!"),
    CSC: n1(function (v) { return v === 0 ? NaN : 1 / Math.sin(v); }, "#DIV/0!"),
    CSCH: n1(function (v) { return v === 0 ? NaN : 2 / (Math.exp(v) - Math.exp(-v)); }, "#DIV/0!"),
    SEC: n1(function (v) { return 1 / Math.cos(v); }),
    SECH: n1(function (v) { return 2 / (Math.exp(v) + Math.exp(-v)); }),
    ACOT: n1(function (v) { return Math.PI / 2 - Math.atan(v); }),
    ACOTH: n1(function (v) { return Math.abs(v) <= 1 ? NaN : 0.5 * Math.log((v + 1) / (v - 1)); }),
    DEGREES: n1(function (v) { return v * 180 / Math.PI; }),
    RADIANS: n1(function (v) { return v * Math.PI / 180; }),
    PI: function () { return Math.PI; },
    EXP: n1(Math.exp),
    LN: n1(function (v) { return v <= 0 ? NaN : Math.log(v); }),
    LOG10: n1(function (v) { return v <= 0 ? NaN : Math.log(v) / Math.LN10; }),
    LOG: function (a) {
      var x = num(a[0]); if (isErr(x)) return x; var b = a.length > 1 ? num(a[1]) : 10; if (isErr(b)) return b;
      if (x <= 0 || b <= 0) return ERR("#NUM!"); if (b === 1) return ERR("#DIV/0!"); return Math.log(x) / Math.log(b);
    },
    SIGN: n1(sig),
    SQRTPI: n1(function (v) { return v < 0 ? NaN : Math.sqrt(v * Math.PI); }),
    EVEN: n1(function (v) { var r = 2 * Math.ceil(Math.abs(v) / 2); return v < 0 ? -r : r; }),
    ODD: n1(function (v) { var r = Math.ceil(Math.abs(v)); if (r % 2 === 0) r += 1; return v < 0 ? -r : r; }),
    FACT: n1(function (v) { v = Math.floor(v); return v < 0 || v > 170 ? NaN : fact(v); }),
    FACTDOUBLE: n1(function (v) { v = Math.floor(v); if (v < -1) return NaN; var r = 1; for (var i = v; i > 1; i -= 2) r *= i; return r; }),
    COMBIN: function (a) { return two(a, function (n, k) { n = Math.floor(n); k = Math.floor(k); if (n < 0 || k < 0 || k > n) return ERR("#NUM!"); var r = 1; k = Math.min(k, n - k); for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }); },
    COMBINA: function (a) { return two(a, function (n, k) { n = Math.floor(n); k = Math.floor(k); if (n < 0 || k < 0 || (n === 0 && k > 0)) return ERR("#NUM!"); if (n === 0 && k === 0) return 1; var N = n + k - 1, K = Math.min(k, N - k), r = 1; for (var i = 1; i <= K; i++) r = r * (N - K + i) / i; return Math.round(r); }); },
    PERMUT: function (a) { return two(a, function (n, k) { n = Math.floor(n); k = Math.floor(k); if (n <= 0 || k < 0 || k > n) return ERR("#NUM!"); var r = 1; for (var i = 0; i < k; i++) r *= (n - i); return r; }); },
    PERMUTATIONA: function (a) { return two(a, function (n, k) { n = Math.floor(n); k = Math.floor(k); if (n < 0 || k < 0) return ERR("#NUM!"); return Math.pow(n, k); }); },
    GCD: function (a) { var v = ints(a); if (isErr(v)) return v; return v.reduce(gcd2, 0); },
    LCM: function (a) { var v = ints(a); if (isErr(v)) return v; var r = 1; for (var i = 0; i < v.length; i++) { if (v[i] === 0) return 0; r = r / gcd2(r, v[i]) * v[i]; } return r; },
    MULTINOMIAL: function (a) { var v = ints(a); if (isErr(v)) return v; var s = 0, d = 1; v.forEach(function (x) { s += x; d *= fact(x); }); return Math.round(fact(s) / d); },
    QUOTIENT: function (a) { return two(a, function (x, y) { return y === 0 ? ERR("#DIV/0!") : (x / y < 0 ? Math.ceil(x / y) : Math.floor(x / y)); }); },
    TRUNC: function (a) { var v = num(a[0]); if (isErr(v)) return v; var d = a.length > 1 ? num(a[1]) : 0; if (isErr(d)) return d; var p = Math.pow(10, Math.trunc(d)); return Math.trunc(v * p) / p; },
    PRODUCT: function (a) { var f = flat(a); if (!f.length) return 0; return f.reduce(function (x, y) { return x * y; }, 1); },
    SUMSQ: function (a) { return flat(a).reduce(function (x, y) { return x + y * y; }, 0); },
    SUMX2MY2: function (a) { var p = pairs(a); if (isErr(p)) return p; var s = 0; for (var i = 0; i < p[0].length; i++) s += p[0][i] * p[0][i] - p[1][i] * p[1][i]; return s; },
    SUMX2PY2: function (a) { var p = pairs(a); if (isErr(p)) return p; var s = 0; for (var i = 0; i < p[0].length; i++) s += p[0][i] * p[0][i] + p[1][i] * p[1][i]; return s; },
    SUMXMY2: function (a) { var p = pairs(a); if (isErr(p)) return p; var s = 0; for (var i = 0; i < p[0].length; i++) s += Math.pow(p[0][i] - p[1][i], 2); return s; },
    SERIESSUM: function (a) {
      var x = num(a[0]), n = num(a[1]), m = num(a[2]); if (isErr(x)) return x; if (isErr(n)) return n; if (isErr(m)) return m;
      var c = flat([a[3]]); var s = 0; for (var i = 0; i < c.length; i++) s += c[i] * Math.pow(x, n + i * m); return s;
    },
    "FLOOR.MATH": function (a) {
      var v = num(a[0]); if (isErr(v)) return v; var s = a.length > 1 ? num(a[1]) : 1; if (isErr(s)) return s; var m = a.length > 2 ? num(a[2]) : 0; if (isErr(m)) return m;
      if (s === 0) return 0; s = Math.abs(s); if (v >= 0) return Math.floor(v / s) * s; return m ? -Math.floor(Math.abs(v) / s) * s : -Math.ceil(Math.abs(v) / s) * s;
    },
    "CEILING.PRECISE": function (a) { var v = num(a[0]); if (isErr(v)) return v; var s = a.length > 1 ? num(a[1]) : 1; if (isErr(s)) return s; if (s === 0) return 0; s = Math.abs(s); return Math.ceil(v / s) * s; },
    "ISO.CEILING": function (a) { var v = num(a[0]); if (isErr(v)) return v; var s = a.length > 1 ? num(a[1]) : 1; if (isErr(s)) return s; if (s === 0) return 0; s = Math.abs(s); return Math.ceil(v / s) * s; },
    "FLOOR.PRECISE": function (a) { var v = num(a[0]); if (isErr(v)) return v; var s = a.length > 1 ? num(a[1]) : 1; if (isErr(s)) return s; if (s === 0) return 0; s = Math.abs(s); return Math.floor(v / s) * s; },
    ROMAN: function (a) { var v = num(a[0]); if (isErr(v)) return v; v = Math.floor(v); if (v < 0 || v > 3999) return ERR("#VALUE!"); if (v === 0) return ""; var r = ""; roman.forEach(function (p) { while (v >= p[0]) { r += p[1]; v -= p[0]; } }); return r; },
    ARABIC: function (a) {
      var t = String(a[0] == null ? "" : a[0]).toUpperCase().trim(); if (t === "") return 0;
      var neg = false; if (t.charAt(0) === "-") { neg = true; t = t.slice(1); }
      if (!/^[MDCLXVI]+$/.test(t)) return ERR("#VALUE!");
      var val = { M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 }, s = 0;
      for (var i = 0; i < t.length; i++) { var c = val[t[i]], nx = val[t[i + 1]] || 0; s += c < nx ? -c : c; }
      return neg ? -s : s;
    },
    BASE: function (a) {
      var v = num(a[0]), r = num(a[1]); if (isErr(v)) return v; if (isErr(r)) return r; var ml = a.length > 2 ? num(a[2]) : 0; if (isErr(ml)) return ml;
      v = Math.floor(v); r = Math.floor(r); if (v < 0 || r < 2 || r > 36) return ERR("#NUM!");
      var s = v.toString(r).toUpperCase(); while (s.length < ml) s = "0" + s; return s;
    },
    DECIMAL: function (a) {
      var t = String(a[0] == null ? "" : a[0]).toUpperCase().trim(), r = num(a[1]); if (isErr(r)) return r; r = Math.floor(r); if (r < 2 || r > 36) return ERR("#NUM!");
      if (t === "") return 0; var dg = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", s = 0;
      for (var i = 0; i < t.length; i++) { var d = dg.indexOf(t[i]); if (d < 0 || d >= r) return ERR("#NUM!"); s = s * r + d; } return s;
    },
    PERCENTOF: function (a) { var p = flat([a[0]]), t = flat([a[1]]); var sp = p.reduce(function (x, y) { return x + y; }, 0), st = t.reduce(function (x, y) { return x + y; }, 0); return st === 0 ? ERR("#DIV/0!") : sp / st; }
  };
  /* simpler, clear negative handling for CEILING.MATH (Excel: negative rounds toward zero unless mode<>0) */
  D["CEILING.MATH"] = function (a) {
    var v = num(a[0]); if (isErr(v)) return v; var s = a.length > 1 ? num(a[1]) : 1; if (isErr(s)) return s; var m = a.length > 2 ? num(a[2]) : 0; if (isErr(m)) return m;
    if (s === 0) return 0; s = Math.abs(s);
    if (v >= 0) return Math.ceil(v / s) * s;
    return m ? -Math.ceil(Math.abs(v) / s) * s : -Math.floor(Math.abs(v) / s) * s;
  };
  FX.ext(D);
})(typeof window !== "undefined" ? window : globalThis);
