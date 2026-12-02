/* Statistics extensions for the Excel engine (distributions, regression, descriptive). */
(function (root) {
  "use strict";
  var FX = root.FX || (typeof module !== "undefined" && module.exports && require("./fx.js"));
  var H = FX.H, num = H.num, ERR = H.ERR, isErr = H.isErr;
  var NUM = function () { return ERR("#NUM!"); };
  /* ---------- numerics ---------- */
  var LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1; var a = LG[0], t = x + 7.5;
    for (var i = 1; i < 9; i++) a += LG[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function gammaFn(x) {
    if (x === Math.floor(x)) { if (x <= 0) return NaN; if (x <= 171) { var r = 1; for (var i = 2; i < x; i++) r *= i; return r; } return Infinity; }
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
    return Math.exp(lgamma(x));
  }
  function gammaP(a, x) {
    if (x <= 0) return 0;
    if (x < a + 1) {
      var ap = a, sum = 1 / a, del = sum;
      for (var n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
      return sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
    }
    var b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (var i = 1; i < 1000; i++) {
      var an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var del2 = d * c; h *= del2;
      if (Math.abs(del2 - 1) < 1e-16) break;
    }
    return 1 - Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  function betacf(x, a, b) {
    var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; var h = d;
    for (var m = 1; m <= 1000; m++) {
      var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
      var del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break;
    }
    return h;
  }
  function betaI(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b;
  }
  function erf(x) { var p = gammaP(0.5, x * x); return x < 0 ? -p : p; }
  function normCdf(z) { return z < 0 ? 0.5 * (1 - gammaP(0.5, z * z / 2)) : 0.5 * (1 + gammaP(0.5, z * z / 2)); }
  function normPdf(z) { return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); }
  function tCdf(t, df) { var p = 0.5 * betaI(df / (df + t * t), df / 2, 0.5); return t > 0 ? 1 - p : p; }
  function tPdf(t, df) { return Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2)) / Math.sqrt(df * Math.PI) * Math.pow(1 + t * t / df, -(df + 1) / 2); }
  function fCdf(x, d1, d2) { return x <= 0 ? 0 : betaI(d1 * x / (d1 * x + d2), d1 / 2, d2 / 2); }
  function fPdf(x, d1, d2) { if (x < 0) return 0; return Math.exp(0.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) - Math.log(x) - (lgamma(d1 / 2) + lgamma(d2 / 2) - lgamma((d1 + d2) / 2))); }
  function chiCdf(x, k) { return x <= 0 ? 0 : gammaP(k / 2, x / 2); }
  function inv(cdf, p, lo, hi, twoSided) {
    var i = 0;
    while (cdf(hi) < p && i++ < 2000) hi = hi * 2 + 1;
    if (twoSided) { i = 0; while (cdf(lo) > p && i++ < 2000) lo = lo * 2 - 1; }
    for (i = 0; i < 400; i++) { var m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; if (hi - lo <= 1e-15 * Math.max(1, Math.abs(m))) break; }
    return (lo + hi) / 2;
  }
  function lchoose(n, k) { return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1); }
  function binPmf(k, n, p) { if (p === 0) return k === 0 ? 1 : 0; if (p === 1) return k === n ? 1 : 0; return Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p)); }
  function binCdf(k, n, p) { var s = 0; for (var i = 0; i <= k; i++) s += binPmf(i, n, p); return Math.min(1, s); }
  /* ---------- argument helpers ---------- */
  function A(a, k) { var o = []; for (var i = 0; i < k; i++) { var v = num(a[i]); if (isErr(v)) return v; o.push(v); } return o; }
  function B(v) { var n = num(v); return n !== 0; }
  function vals(arg) { if (arg && arg.list) return arg.list; var n = num(arg); return isErr(n) ? [] : [n]; }
  function allVals(a) { var o = []; a.forEach(function (x) { vals(x).forEach(function (v) { o.push(v); }); }); return o; }
  function aVals(a) {
    var o = [];
    a.forEach(function (x) {
      if (x && x.map) { Object.keys(x.map).forEach(function (k) { var v = x.map[k]; if (typeof v === "number") o.push(v); else if (v === true || (typeof v === "string" && v.toUpperCase() === "TRUE")) o.push(1); else if (v === false) o.push(0); else if (typeof v === "string" && v !== "") o.push(0); }); }
      else { var n = num(x); if (!isErr(n)) o.push(n); }
    });
    return o;
  }
  function cellsOf(arg) { return arg && arg.map ? Object.keys(arg.map).map(function (k) { return arg.map[k]; }) : null; }
  function colN(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
  function dims(arg) {
    if (!arg || !arg.a) return { r: 1, c: 1 };
    var m1 = /^\$?([A-Z]+)\$?(\d+)$/.exec(arg.a), m2 = /^\$?([A-Z]+)\$?(\d+)$/.exec(arg.b);
    return { r: +m2[2] - +m1[2] + 1, c: colN(m2[1]) - colN(m1[1]) + 1 };
  }
  function pairs(a0, a1) {
    var x = cellsOf(a0), y = cellsOf(a1); if (!x || !y) return ERR("#VALUE!"); if (x.length !== y.length) return ERR("#N/A");
    var xs = [], ys = []; for (var i = 0; i < x.length; i++) if (typeof x[i] === "number" && typeof y[i] === "number") { xs.push(x[i]); ys.push(y[i]); }
    if (xs.length < 1) return ERR("#DIV/0!"); return [xs, ys];
  }
  function mean(f) { var s = 0; for (var i = 0; i < f.length; i++) s += f[i]; return s / f.length; }
  function ss(f) { var m = mean(f), s = 0; for (var i = 0; i < f.length; i++) s += (f[i] - m) * (f[i] - m); return s; }
  function sorted(f) { return f.slice().sort(function (x, y) { return x - y; }); }
  function reg(xs, ys) {
    var n = xs.length, mx = mean(xs), my = mean(ys), sxx = 0, sxy = 0, syy = 0;
    for (var i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); syy += (ys[i] - my) * (ys[i] - my); }
    return { n: n, mx: mx, my: my, sxx: sxx, sxy: sxy, syy: syy, slope: sxy / sxx, icpt: my - sxy / sxx * mx };
  }
  function pq(p) { return p < 0 || p > 1 ? NUM() : null; }
  /* ---------- the functions ---------- */
  var D = {};
  D.AVEDEV = function (a) { var f = allVals(a); if (!f.length) return NUM(); var m = mean(f), s = 0; f.forEach(function (v) { s += Math.abs(v - m); }); return s / f.length; };
  D.DEVSQ = function (a) { var f = allVals(a); if (!f.length) return NUM(); return ss(f); };
  D.GEOMEAN = function (a) { var f = allVals(a); if (!f.length) return NUM(); var s = 0; for (var i = 0; i < f.length; i++) { if (f[i] <= 0) return NUM(); s += Math.log(f[i]); } return Math.exp(s / f.length); };
  D.HARMEAN = function (a) { var f = allVals(a); if (!f.length) return NUM(); var s = 0; for (var i = 0; i < f.length; i++) { if (f[i] <= 0) return NUM(); s += 1 / f[i]; } return f.length / s; };
  D.SKEW = function (a) { var f = allVals(a), n = f.length; if (n < 3) return ERR("#DIV/0!"); var m = mean(f), s = Math.sqrt(ss(f) / (n - 1)); if (s === 0) return ERR("#DIV/0!"); var t = 0; f.forEach(function (v) { t += Math.pow((v - m) / s, 3); }); return n / ((n - 1) * (n - 2)) * t; };
  D["SKEW.P"] = function (a) { var f = allVals(a), n = f.length; if (n < 1) return ERR("#DIV/0!"); var m = mean(f), s = Math.sqrt(ss(f) / n); if (s === 0) return ERR("#DIV/0!"); var t = 0; f.forEach(function (v) { t += Math.pow((v - m) / s, 3); }); return t / n; };
  D.KURT = function (a) { var f = allVals(a), n = f.length; if (n < 4) return ERR("#DIV/0!"); var m = mean(f), s = Math.sqrt(ss(f) / (n - 1)); if (s === 0) return ERR("#DIV/0!"); var t = 0; f.forEach(function (v) { t += Math.pow((v - m) / s, 4); }); return n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) * t - 3 * (n - 1) * (n - 1) / ((n - 2) * (n - 3)); };
  D.TRIMMEAN = function (a) { var f = sorted(vals(a[0])), p = num(a[1]); if (isErr(p)) return p; if (p < 0 || p >= 1 || !f.length) return NUM(); var k = Math.floor(f.length * p / 2); var g = f.slice(k, f.length - k); return mean(g); };
  D["VAR.S"] = function (a) { var f = allVals(a); if (f.length < 2) return ERR("#DIV/0!"); return ss(f) / (f.length - 1); };
  D["VAR.P"] = function (a) { var f = allVals(a); if (f.length < 1) return ERR("#DIV/0!"); return ss(f) / f.length; };
  D.VARP = D["VAR.P"];
  D.VARA = function (a) { var f = aVals(a); if (f.length < 2) return ERR("#DIV/0!"); return ss(f) / (f.length - 1); };
  D.VARPA = function (a) { var f = aVals(a); if (f.length < 1) return ERR("#DIV/0!"); return ss(f) / f.length; };
  D.STDEVA = function (a) { var v = D.VARA(a); return isErr(v) ? v : Math.sqrt(v); };
  D.STDEVPA = function (a) { var v = D.VARPA(a); return isErr(v) ? v : Math.sqrt(v); };
  D.MAXA = function (a) { var f = aVals(a); return f.length ? Math.max.apply(null, f) : 0; };
  D.MINA = function (a) { var f = aVals(a); return f.length ? Math.min.apply(null, f) : 0; };
  /* percentiles */
  function pctInc(f, k) { f = sorted(f); var r = k * (f.length - 1), lo = Math.floor(r); return lo + 1 < f.length ? f[lo] + (r - lo) * (f[lo + 1] - f[lo]) : f[lo]; }
  function pctExc(f, k) { f = sorted(f); var n = f.length; if (k < 1 / (n + 1) || k > n / (n + 1)) return null; var r = k * (n + 1) - 1, lo = Math.floor(r); return lo + 1 < n ? f[lo] + (r - lo) * (f[lo + 1] - f[lo]) : f[lo]; }
  D["PERCENTILE.EXC"] = function (a) { var f = vals(a[0]), k = num(a[1]); if (isErr(k)) return k; if (!f.length) return NUM(); var r = pctExc(f, k); return r === null ? NUM() : r; };
  D["QUARTILE.INC"] = function (a) { var f = vals(a[0]), q = num(a[1]); if (isErr(q)) return q; q = Math.floor(q); if (q < 0 || q > 4 || !f.length) return NUM(); return pctInc(f, q / 4); };
  D["QUARTILE.EXC"] = function (a) { var f = vals(a[0]), q = num(a[1]); if (isErr(q)) return q; q = Math.floor(q); if (q < 1 || q > 3 || !f.length) return NUM(); var r = pctExc(f, q / 4); return r === null ? NUM() : r; };
  function prank(a, exc) {
    var f = sorted(vals(a[0])), x = num(a[1]), sg = a.length > 2 ? Math.floor(num(a[2])) : 3; if (isErr(x)) return x; if (sg < 1) return NUM();
    var n = f.length; if (!n) return ERR("#N/A"); if (x < f[0] || x > f[n - 1]) return ERR("#N/A");
    var pos = -1, i;
    for (i = 0; i < n; i++) if (f[i] === x) { pos = i; break; }
    var r;
    if (pos >= 0) r = exc ? (pos + 1) / (n + 1) : pos / (n - 1);
    else { for (i = 0; i < n - 1; i++) if (f[i] < x && x < f[i + 1]) break; var r0 = exc ? (i + 1) / (n + 1) : i / (n - 1), r1 = exc ? (i + 2) / (n + 1) : (i + 1) / (n - 1); r = r0 + (x - f[i]) / (f[i + 1] - f[i]) * (r1 - r0); }
    var m = Math.pow(10, sg); return Math.floor(r * m + 1e-9) / m;
  }
  D["PERCENTRANK.INC"] = function (a) { return prank(a, false); };
  D["PERCENTRANK.EXC"] = function (a) { return prank(a, true); };
  D.PROB = function (a) {
    var x = a[0] && a[0].list ? cellsOf(a[0]) : null, p = cellsOf(a[1]); if (!x || !p || x.length !== p.length) return ERR("#N/A");
    var lo = num(a[2]); if (isErr(lo)) return lo; var hi = a.length > 3 ? num(a[3]) : lo; if (isErr(hi)) return hi;
    var tot = 0, s = 0; for (var i = 0; i < p.length; i++) { if (typeof p[i] !== "number" || p[i] < 0 || p[i] > 1) return NUM(); tot += p[i]; if (x[i] >= lo && x[i] <= hi) s += p[i]; }
    if (Math.abs(tot - 1) > 1e-9) return NUM(); return s;
  };
  D.FREQUENCY = function (a) {
    var d = vals(a[0]), b = sorted(vals(a[1])), out = []; for (var i = 0; i <= b.length; i++) out.push(0);
    d.forEach(function (v) { for (var i = 0; i < b.length; i++) if (v <= b[i]) { out[i]++; return; } out[b.length]++; });
    return { spill: out.map(function (v) { return [v]; }) };
  };
  /* normal family */
  D["NORM.S.DIST"] = function (a) { var p = A(a, 1); if (isErr(p)) return p; return a.length > 1 && !B(a[1]) ? normPdf(p[0]) : normCdf(p[0]); };
  D["NORM.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[2] <= 0) return NUM(); var z = (p[0] - p[1]) / p[2]; return B(a[3]) ? normCdf(z) : normPdf(z) / p[2]; };
  D["NORM.S.INV"] = function (a) { var p = A(a, 1); if (isErr(p)) return p; if (p[0] <= 0 || p[0] >= 1) return NUM(); return inv(normCdf, p[0], -1, 1, true); };
  D["NORM.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[0] <= 0 || p[0] >= 1 || p[2] <= 0) return NUM(); return p[1] + p[2] * inv(normCdf, p[0], -1, 1, true); };
  D.PHI = function (a) { var p = A(a, 1); if (isErr(p)) return p; return normPdf(p[0]); };
  D.GAUSS = function (a) { var p = A(a, 1); if (isErr(p)) return p; return normCdf(p[0]) - 0.5; };
  D.STANDARDIZE = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[2] <= 0) return NUM(); return (p[0] - p[1]) / p[2]; };
  D["LOGNORM.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[0] <= 0 || p[2] <= 0) return NUM(); var z = (Math.log(p[0]) - p[1]) / p[2]; return B(a[3]) ? normCdf(z) : normPdf(z) / (p[0] * p[2]); };
  D["LOGNORM.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[0] <= 0 || p[0] >= 1 || p[2] <= 0) return NUM(); return Math.exp(p[1] + p[2] * inv(normCdf, p[0], -1, 1, true)); };
  D.FISHER = function (a) { var p = A(a, 1); if (isErr(p)) return p; if (p[0] <= -1 || p[0] >= 1) return NUM(); return 0.5 * Math.log((1 + p[0]) / (1 - p[0])); };
  D.FISHERINV = function (a) { var p = A(a, 1); if (isErr(p)) return p; var e = Math.exp(2 * p[0]); return (e - 1) / (e + 1); };
  D["CONFIDENCE.NORM"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[0] <= 0 || p[0] >= 1 || p[1] <= 0 || Math.floor(p[2]) < 1) return NUM(); return inv(normCdf, 1 - p[0] / 2, -1, 1, true) * p[1] / Math.sqrt(Math.floor(p[2])); };
  D["CONFIDENCE.T"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var n = Math.floor(p[2]); if (p[0] <= 0 || p[0] >= 1 || p[1] <= 0 || n < 1) return NUM(); if (n === 1) return ERR("#DIV/0!"); return inv(function (t) { return tCdf(t, n - 1); }, 1 - p[0] / 2, -1, 1, true) * p[1] / Math.sqrt(n); };
  /* discrete */
  D["BINOM.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var k = Math.floor(p[0]), n = Math.floor(p[1]); if (k < 0 || k > n || p[2] < 0 || p[2] > 1) return NUM(); return B(a[3]) ? binCdf(k, n, p[2]) : binPmf(k, n, p[2]); };
  D["BINOM.DIST.RANGE"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var n = Math.floor(p[0]), s = Math.floor(p[2]), s2 = a.length > 3 ? Math.floor(num(a[3])) : s; if (p[1] < 0 || p[1] > 1 || n < 0 || s < 0 || s > n || s2 < s || s2 > n) return NUM(); var t = 0; for (var i = s; i <= s2; i++) t += binPmf(i, n, p[1]); return t; };
  D["BINOM.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var n = Math.floor(p[0]); if (n < 0 || p[1] < 0 || p[1] > 1 || p[2] < 0 || p[2] > 1) return NUM(); var s = 0; for (var k = 0; k <= n; k++) { s += binPmf(k, n, p[1]); if (s >= p[2] - 1e-12) return k; } return n; };
  D["NEGBINOM.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var f = Math.floor(p[0]), s = Math.floor(p[1]), pr = p[2]; if (f < 0 || s < 1 || pr < 0 || pr > 1) return NUM(); var pm = function (i) { return Math.exp(lchoose(i + s - 1, i) + s * Math.log(pr) + i * Math.log(1 - pr)); }; if (!B(a[3])) return pm(f); var t = 0; for (var i = 0; i <= f; i++) t += pm(i); return Math.min(1, t); };
  D["HYPGEOM.DIST"] = function (a) { var p = A(a, 4); if (isErr(p)) return p; var s = Math.floor(p[0]), n = Math.floor(p[1]), M = Math.floor(p[2]), N = Math.floor(p[3]); if (n < 0 || n > N || M < 0 || M > N || s < 0 || s > n || s > M || n - s > N - M) return NUM(); var pm = function (i) { if (i < 0 || i > n || i > M || n - i > N - M) return 0; return Math.exp(lchoose(M, i) + lchoose(N - M, n - i) - lchoose(N, n)); }; if (!B(a[4])) return pm(s); var t = 0; for (var i = 0; i <= s; i++) t += pm(i); return Math.min(1, t); };
  D["POISSON.DIST"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var x = Math.floor(p[0]), m = p[1]; if (x < 0 || m < 0) return NUM(); var pm = function (i) { return m === 0 ? (i === 0 ? 1 : 0) : Math.exp(-m + i * Math.log(m) - lgamma(i + 1)); }; if (!B(a[2])) return pm(x); var t = 0; for (var i = 0; i <= x; i++) t += pm(i); return Math.min(1, t); };
  /* continuous */
  D["EXPON.DIST"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; if (p[0] < 0 || p[1] <= 0) return NUM(); return B(a[2]) ? 1 - Math.exp(-p[1] * p[0]) : p[1] * Math.exp(-p[1] * p[0]); };
  D["WEIBULL.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var x = p[0], al = p[1], be = p[2]; if (x < 0 || al <= 0 || be <= 0) return NUM(); return B(a[3]) ? 1 - Math.exp(-Math.pow(x / be, al)) : al / Math.pow(be, al) * Math.pow(x, al - 1) * Math.exp(-Math.pow(x / be, al)); };
  D["GAMMA.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var x = p[0], al = p[1], be = p[2]; if (x < 0 || al <= 0 || be <= 0) return NUM(); if (B(a[3])) return gammaP(al, x / be); if (x === 0) return al === 1 ? 1 / be : (al < 1 ? ERR("#NUM!") : 0); return Math.exp((al - 1) * Math.log(x) - x / be - lgamma(al) - al * Math.log(be)); };
  D["GAMMA.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; if (p[0] < 0 || p[0] >= 1 || p[1] <= 0 || p[2] <= 0) return NUM(); if (p[0] === 0) return 0; return p[2] * inv(function (x) { return gammaP(p[1], x); }, p[0], 0, 1, false); };
  D.GAMMA = function (a) { var p = A(a, 1); if (isErr(p)) return p; var r = gammaFn(p[0]); return (r !== r || !isFinite(r)) ? NUM() : r; };
  D.GAMMALN = function (a) { var p = A(a, 1); if (isErr(p)) return p; if (p[0] <= 0) return NUM(); return lgamma(p[0]); };
  D["GAMMALN.PRECISE"] = D.GAMMALN;
  D["BETA.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var lo = a.length > 4 ? num(a[4]) : 0, hi = a.length > 5 ? num(a[5]) : 1; if (isErr(lo)) return lo; if (isErr(hi)) return hi; var x = p[0], al = p[1], be = p[2]; if (al <= 0 || be <= 0 || x < lo || x > hi || lo === hi) return NUM(); var z = (x - lo) / (hi - lo); if (B(a[3])) return betaI(z, al, be); if (z === 0 || z === 1) return ERR("#NUM!"); return Math.exp((al - 1) * Math.log(z) + (be - 1) * Math.log(1 - z) - (lgamma(al) + lgamma(be) - lgamma(al + be))) / (hi - lo); };
  D["BETA.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var lo = a.length > 3 ? num(a[3]) : 0, hi = a.length > 4 ? num(a[4]) : 1; if (p[0] <= 0 || p[0] >= 1 || p[1] <= 0 || p[2] <= 0 || lo >= hi) return NUM(); return lo + (hi - lo) * inv(function (x) { return betaI(x, p[1], p[2]); }, p[0], 0, 1, false) ; };
  /* the inverse above expands hi beyond 1 harmlessly because betaI(x>=1)=1 */
  D["CHISQ.DIST"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var k = Math.floor(p[1]); if (p[0] < 0 || k < 1) return NUM(); return B(a[2]) ? chiCdf(p[0], k) : (p[0] === 0 ? (k === 2 ? 0.5 : (k === 1 ? ERR("#NUM!") : 0)) : Math.exp((k / 2 - 1) * Math.log(p[0]) - p[0] / 2 - (k / 2) * Math.log(2) - lgamma(k / 2))); };
  D["CHISQ.DIST.RT"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var k = Math.floor(p[1]); if (p[0] < 0 || k < 1) return NUM(); return 1 - chiCdf(p[0], k); };
  D["CHISQ.INV"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var k = Math.floor(p[1]); if (p[0] < 0 || p[0] >= 1 || k < 1) return NUM(); if (p[0] === 0) return 0; return inv(function (x) { return chiCdf(x, k); }, p[0], 0, 1, false); };
  D["CHISQ.INV.RT"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var k = Math.floor(p[1]); if (p[0] <= 0 || p[0] > 1 || k < 1) return NUM(); if (p[0] === 1) return 0; return inv(function (x) { return chiCdf(x, k); }, 1 - p[0], 0, 1, false); };
  D["CHISQ.TEST"] = function (a) {
    var o = cellsOf(a[0]), e = cellsOf(a[1]); if (!o || !e || o.length !== e.length) return ERR("#N/A");
    var d = dims(a[0]), x = 0; for (var i = 0; i < o.length; i++) { if (typeof o[i] !== "number" || typeof e[i] !== "number") return ERR("#VALUE!"); if (e[i] === 0) return ERR("#DIV/0!"); x += (o[i] - e[i]) * (o[i] - e[i]) / e[i]; }
    var df = d.r === 1 ? d.c - 1 : d.c === 1 ? d.r - 1 : (d.r - 1) * (d.c - 1); if (df < 1) return ERR("#DIV/0!"); return 1 - chiCdf(x, df);
  };
  D["F.DIST"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var d1 = Math.floor(p[1]), d2 = Math.floor(p[2]); if (p[0] < 0 || d1 < 1 || d2 < 1) return NUM(); return B(a[3]) ? fCdf(p[0], d1, d2) : fPdf(p[0], d1, d2); };
  D["F.DIST.RT"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var d1 = Math.floor(p[1]), d2 = Math.floor(p[2]); if (p[0] < 0 || d1 < 1 || d2 < 1) return NUM(); return 1 - fCdf(p[0], d1, d2); };
  D["F.INV"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var d1 = Math.floor(p[1]), d2 = Math.floor(p[2]); if (p[0] <= 0 || p[0] >= 1 || d1 < 1 || d2 < 1) return NUM(); return inv(function (x) { return fCdf(x, d1, d2); }, p[0], 0, 1, false); };
  D["F.INV.RT"] = function (a) { var p = A(a, 3); if (isErr(p)) return p; var d1 = Math.floor(p[1]), d2 = Math.floor(p[2]); if (p[0] <= 0 || p[0] >= 1 || d1 < 1 || d2 < 1) return NUM(); return inv(function (x) { return fCdf(x, d1, d2); }, 1 - p[0], 0, 1, false); };
  D["F.TEST"] = function (a) { var x = vals(a[0]), y = vals(a[1]); if (x.length < 2 || y.length < 2) return ERR("#DIV/0!"); var v1 = ss(x) / (x.length - 1), v2 = ss(y) / (y.length - 1); if (v1 === 0 || v2 === 0) return ERR("#DIV/0!"); var f = v1 / v2, d1 = x.length - 1, d2 = y.length - 1; var p = 2 * Math.min(fCdf(f, d1, d2), 1 - fCdf(f, d1, d2)); return Math.min(1, p); };
  D["T.DIST"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var d = Math.floor(p[1]); if (d < 1) return NUM(); return B(a[2]) ? tCdf(p[0], d) : tPdf(p[0], d); };
  D["T.DIST.2T"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var d = Math.floor(p[1]); if (d < 1 || p[0] < 0) return NUM(); return 2 * (1 - tCdf(p[0], d)); };
  D["T.DIST.RT"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var d = Math.floor(p[1]); if (d < 1) return NUM(); return 1 - tCdf(p[0], d); };
  D["T.INV"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var d = Math.floor(p[1]); if (p[0] <= 0 || p[0] >= 1 || d < 1) return NUM(); return inv(function (t) { return tCdf(t, d); }, p[0], -1, 1, true); };
  D["T.INV.2T"] = function (a) { var p = A(a, 2); if (isErr(p)) return p; var d = Math.floor(p[1]); if (p[0] <= 0 || p[0] > 1 || d < 1) return NUM(); return inv(function (t) { return tCdf(t, d); }, 1 - p[0] / 2, -1, 1, true); };
  D["T.TEST"] = function (a) {
    var tails = Math.floor(num(a[2])), type = Math.floor(num(a[3])); if (tails !== 1 && tails !== 2) return NUM(); var t, df;
    if (type === 1) { var pr = pairs(a[0], a[1]); if (isErr(pr)) return pr; var d = pr[0].map(function (v, i) { return v - pr[1][i]; }); var n = d.length; if (n < 2) return ERR("#DIV/0!"); var s = Math.sqrt(ss(d) / (n - 1)); if (s === 0) return ERR("#DIV/0!"); t = mean(d) / (s / Math.sqrt(n)); df = n - 1; }
    else {
      var x = vals(a[0]), y = vals(a[1]); if (x.length < 2 || y.length < 2) return ERR("#DIV/0!"); var v1 = ss(x) / (x.length - 1), v2 = ss(y) / (y.length - 1), n1 = x.length, n2 = y.length;
      if (type === 2) { var sp = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2); t = (mean(x) - mean(y)) / Math.sqrt(sp * (1 / n1 + 1 / n2)); df = n1 + n2 - 2; }
      else if (type === 3) { var q1 = v1 / n1, q2 = v2 / n2; t = (mean(x) - mean(y)) / Math.sqrt(q1 + q2); df = Math.pow(q1 + q2, 2) / (q1 * q1 / (n1 - 1) + q2 * q2 / (n2 - 1)); }
      else return NUM();
    }
    if (t !== t || !isFinite(t)) return ERR("#DIV/0!");
    var tail = 1 - tCdf(Math.abs(t), df); return tails === 2 ? 2 * tail : tail;
  };
  D["Z.TEST"] = function (a) { var f = vals(a[0]), x = num(a[1]); if (isErr(x)) return x; var n = f.length; if (!n) return ERR("#N/A"); var sg = a.length > 2 ? num(a[2]) : Math.sqrt(ss(f) / (n - 1)); if (isErr(sg)) return sg; if (n < 2 && a.length < 3) return ERR("#DIV/0!"); if (sg <= 0) return NUM(); return 1 - normCdf((mean(f) - x) / (sg / Math.sqrt(n))); };
  /* regression */
  function two(a, f) { var p = pairs(a[0], a[1]); if (isErr(p)) return p; return f(p[0], p[1]); }
  D.CORREL = function (a) { return two(a, function (x, y) { if (x.length < 2) return ERR("#DIV/0!"); var r = reg(x, y); var d = Math.sqrt(r.sxx * r.syy); return d === 0 ? ERR("#DIV/0!") : r.sxy / d; }); };
  D.PEARSON = D.CORREL;
  D.RSQ = function (a) { var r = D.CORREL(a); return isErr(r) ? r : r * r; };
  D.SLOPE = function (a) { return two([a[1], a[0]], function (x, y) { if (x.length < 2) return ERR("#DIV/0!"); var r = reg(x, y); return r.sxx === 0 ? ERR("#DIV/0!") : r.slope; }); };
  D.INTERCEPT = function (a) { return two([a[1], a[0]], function (x, y) { if (x.length < 2) return ERR("#DIV/0!"); var r = reg(x, y); return r.sxx === 0 ? ERR("#DIV/0!") : r.icpt; }); };
  D.STEYX = function (a) { return two([a[1], a[0]], function (x, y) { if (x.length < 3) return ERR("#DIV/0!"); var r = reg(x, y); return Math.sqrt((r.syy - r.slope * r.sxy) / (r.n - 2)); }); };
  D["COVARIANCE.P"] = function (a) { return two(a, function (x, y) { var r = reg(x, y); return r.sxy / r.n; }); };
  D["COVARIANCE.S"] = function (a) { return two(a, function (x, y) { if (x.length < 2) return ERR("#DIV/0!"); var r = reg(x, y); return r.sxy / (r.n - 1); }); };
  D["FORECAST.LINEAR"] = function (a) { var x0 = num(a[0]); if (isErr(x0)) return x0; return two([a[2], a[1]], function (x, y) { var r = reg(x, y); return r.sxx === 0 ? ERR("#DIV/0!") : r.icpt + r.slope * x0; }); };
  function setup(a, logY) {
    var y = cellsOf(a[0]); if (!y) return ERR("#VALUE!"); var xs, ys = y.filter(function (v) { return typeof v === "number"; });
    if (a[1] && a[1].map) { var p = pairs(a[1], a[0]); if (isErr(p)) return p; xs = p[0]; ys = p[1]; }
    else { xs = ys.map(function (v, i) { return i + 1; }); }
    if (logY) { for (var i = 0; i < ys.length; i++) { if (ys[i] <= 0) return NUM(); } ys = ys.map(Math.log); }
    return { xs: xs, ys: ys };
  }
  function fit(s, cst) {
    if (cst) return reg(s.xs, s.ys);
    var sxx = 0, sxy = 0; for (var i = 0; i < s.xs.length; i++) { sxx += s.xs[i] * s.xs[i]; sxy += s.xs[i] * s.ys[i]; }
    return { slope: sxy / sxx, icpt: 0, n: s.xs.length };
  }
  function shape(arg, k) { var d = dims(arg); return d.r === 1 && d.c > 1 ? "row" : "col"; }
  function predict(a, logY) {
    var s = setup(a, logY); if (isErr(s)) return s; var cst = a.length > 3 ? B(a[3]) : true; var f = fit(s, cst);
    var nx = a[2] && a[2].map ? vals(a[2]) : (a[2] !== undefined && a[2] !== null && a[2] !== "" ? [num(a[2])] : s.xs), sh = a[2] && a[2].map ? shape(a[2]) : (a[1] && a[1].map ? shape(a[1]) : shape(a[0]));
    var out = nx.map(function (x) { var v = f.icpt + f.slope * x; return logY ? Math.exp(v) : v; });
    if (out.length === 1) return out[0];
    return { spill: sh === "row" ? [out] : out.map(function (v) { return [v]; }) };
  }
  D.TREND = function (a) { return predict(a, false); };
  D.GROWTH = function (a) { return predict(a, true); };
  function lin(a, logY) {
    var s = setup(a, logY); if (isErr(s)) return s; var cst = a.length > 2 ? B(a[2]) : true, st = a.length > 3 ? B(a[3]) : false;
    var n = s.xs.length, f = fit(s, cst); var m = logY ? Math.exp(f.slope) : f.slope, b = logY ? Math.exp(f.icpt) : f.icpt;
    var rows = [[m, b]]; if (!st) return { spill: rows };
    var ssres = 0, ssreg, syy, i; for (i = 0; i < n; i++) { var e = s.ys[i] - (f.icpt + f.slope * s.xs[i]); ssres += e * e; }
    var df = cst ? n - 2 : n - 1;
    if (cst) { syy = ss(s.ys); ssreg = syy - ssres; } else { syy = s.ys.reduce(function (t, v) { return t + v * v; }, 0); ssreg = syy - ssres; }
    var sxx = cst ? f.sxx : s.xs.reduce(function (t, v) { return t + v * v; }, 0);
    var sey = df > 0 ? Math.sqrt(ssres / df) : 0, seM = sey / Math.sqrt(sxx), seB = cst ? sey * Math.sqrt(1 / n + f.mx * f.mx / f.sxx) : ERR("#N/A");
    var NA = ERR("#N/A");
    rows.push([seM, seB]); rows.push([ssreg / syy, sey]); rows.push([ssreg / (ssres / df), df]); rows.push([ssreg, ssres]);
    return { spill: rows };
  }
  D.LINEST = function (a) { return lin(a, false); };
  D.LOGEST = function (a) { return lin(a, true); };
  /* compatibility names */
  function alias(newName, oldName, wrap) { D[oldName] = wrap ? function (a) { return wrap(a, D[newName]); } : D[newName]; }
  alias("BETA.DIST", "BETADIST", function (a, f) { var b = [a[0], a[1], a[2], true]; if (a[3] !== undefined) b.push(a[3]); if (a[4] !== undefined) b.push(a[4]); return f(b); });
  alias("BETA.INV", "BETAINV");
  alias("BINOM.DIST", "BINOMDIST");
  alias("CHISQ.DIST.RT", "CHIDIST");
  alias("CHISQ.INV.RT", "CHIINV");
  alias("CHISQ.TEST", "CHITEST");
  alias("CONFIDENCE.NORM", "CONFIDENCE");
  alias("COVARIANCE.P", "COVAR");
  alias("BINOM.INV", "CRITBINOM");
  alias("EXPON.DIST", "EXPONDIST");
  alias("F.DIST.RT", "FDIST");
  alias("F.INV.RT", "FINV");
  alias("FORECAST.LINEAR", "FORECAST");
  alias("F.TEST", "FTEST");
  alias("GAMMA.DIST", "GAMMADIST");
  alias("GAMMA.INV", "GAMMAINV");
  alias("HYPGEOM.DIST", "HYPGEOMDIST", function (a, f) { return f([a[0], a[1], a[2], a[3], false]); });
  alias("LOGNORM.INV", "LOGINV");
  alias("LOGNORM.DIST", "LOGNORMDIST", function (a, f) { return f([a[0], a[1], a[2], true]); });
  alias("NEGBINOM.DIST", "NEGBINOMDIST", function (a, f) { return f([a[0], a[1], a[2], false]); });
  alias("NORM.DIST", "NORMDIST");
  alias("NORM.INV", "NORMINV");
  alias("NORM.S.DIST", "NORMSDIST", function (a, f) { return f([a[0], true]); });
  alias("NORM.S.INV", "NORMSINV");
  alias("PERCENTRANK.INC", "PERCENTRANK");
  alias("POISSON.DIST", "POISSON");
  alias("QUARTILE.INC", "QUARTILE");
  alias("T.INV.2T", "TINV");
  alias("WEIBULL.DIST", "WEIBULL");
  alias("Z.TEST", "ZTEST");
  alias("T.TEST", "TTEST");
  D.TDIST = function (a) { var p = A(a, 3); if (isErr(p)) return p; var d = Math.floor(p[1]), t = Math.floor(p[2]); if (d < 1 || p[0] < 0 || (t !== 1 && t !== 2)) return NUM(); var r = 1 - tCdf(p[0], d); return t === 2 ? 2 * r : r; };
  FX.ext(D);
  FX.STAT = { lgamma: lgamma, betaI: betaI, gammaP: gammaP };
})(typeof window !== "undefined" ? window : globalThis);
