/* Financial functions for the Excel engine. */
(function (root) {
  "use strict";
  var FX = root.FX || (typeof module !== "undefined" && module.exports && require("./fx.js"));
  var H = FX.H, num = H.num, ERR = H.ERR, flat = H.flat, isErr = H.isErr;
  var S0 = Date.UTC(1899, 11, 30), DAY = 86400000;
  function ymd(s) { var t = new Date(S0 + Math.floor(s) * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function ser(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - S0) / DAY); }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function dim(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function eom(s) { var t = ymd(s); return t.d === dim(t.y, t.m); }
  function d360us(s, e) {
    var a = ymd(s), b = ymd(e), d1 = a.d, d2 = b.d;
    if (d1 === 31 || (a.m === 2 && d1 === dim(a.y, 2))) { if (a.m === 2 && d1 === dim(a.y, 2) && b.m === 2 && d2 === dim(b.y, 2)) d2 = 30; d1 = 30; }
    if (d2 === 31 && d1 >= 30) d2 = 30;
    return (b.y - a.y) * 360 + (b.m - a.m) * 30 + (d2 - d1);
  }
  function d360eu(s, e) { var a = ymd(s), b = ymd(e), d1 = Math.min(a.d, 30), d2 = Math.min(b.d, 30); return (b.y - a.y) * 360 + (b.m - a.m) * 30 + (d2 - d1); }
  function yf(s, e, b) {
    if (e < s) { var t = s; s = e; e = t; }
    if (b === 0) return d360us(s, e) / 360;
    if (b === 2) return (e - s) / 360;
    if (b === 3) return (e - s) / 365;
    if (b === 4) return d360eu(s, e) / 360;
    var a = ymd(s), c = ymd(e);
    if (a.y === c.y) return (e - s) / (isLeap(a.y) ? 366 : 365);
    var sum = 0, n = c.y - a.y + 1; for (var y = a.y; y <= c.y; y++) sum += isLeap(y) ? 366 : 365;
    var diff = e - s;
    var same = (c.y - a.y === 1) && (c.m < a.m || (c.m === a.m && c.d <= a.d));
    if (same) { var ly = (isLeap(a.y) && (a.m < 3)) || (isLeap(c.y) && (c.m > 2 || (c.m === 2 && c.d === 29))) ; return diff / (ly ? 366 : 365); }
    return diff / (sum / n);
  }
  function daysIn(s, e, b) { return b === 0 ? d360us(s, e) : b === 4 ? d360eu(s, e) : (e - s); }
  function basisYear(s, e, b) { if (b === 3) return 365; if (b === 0 || b === 2 || b === 4) return 360; var a = ymd(s), c = ymd(e); if (a.y === c.y) return isLeap(a.y) ? 366 : 365; var sum = 0, n = c.y - a.y + 1; for (var y = a.y; y <= c.y; y++) sum += isLeap(y) ? 366 : 365; return sum / n; }
  function addM(s, k, forceEom) { var t = ymd(s), m0 = t.y * 12 + (t.m - 1) + k, y = Math.floor(m0 / 12), m = m0 - y * 12 + 1, d = forceEom ? dim(y, m) : Math.min(t.d, dim(y, m)); return ser(y, m, d); }
  function nums(a, from, cnt) { var o = []; for (var i = 0; i < cnt; i++) { var v = num(a[from + i]); if (isErr(v)) return v; o.push(v); } return o; }
  function opt(a, i, d) { return a.length > i && a[i] !== "" && a[i] != null ? num(a[i]) : d; }
  function intg(v) { return Math.floor(v); }
  /* time value of money */
  function fvf(r, n, p, pv, t) { return r === 0 ? -(pv + p * n) : -(pv * Math.pow(1 + r, n) + p * (1 + r * t) * (Math.pow(1 + r, n) - 1) / r); }
  function pmtf(r, n, pv, fv, t) { if (r === 0) return -(pv + fv) / n; var q = Math.pow(1 + r, n); return -(fv + pv * q) * r / ((1 + r * t) * (q - 1)); }
  function ipmtf(r, per, n, pv, fv, t) { var p = pmtf(r, n, pv, fv, t); if (t === 1 && per === 1) return 0; var i = fvf(r, per - 1, p, pv, t) * r; return t === 1 ? i / (1 + r) : i; }
  function vals(a) { return flat([a]); }
  function npvf(r, v) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i] / Math.pow(1 + r, i + 1); return s; }
  function irrf(v, g) {
    var pos = false, neg = false; v.forEach(function (x) { if (x > 0) pos = true; if (x < 0) neg = true; }); if (!pos || !neg) return ERR("#NUM!");
    var f = function (r) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i] / Math.pow(1 + r, i); return s; };
    var r = g;
    for (var it = 0; it < 100; it++) { var y = f(r), h = 1e-7, d = (f(r + h) - y) / h; if (d === 0) break; var nr = r - y / d; if (nr <= -1) nr = (r - 1) / 2; if (Math.abs(nr - r) < 1e-12) { return nr; } r = nr; }
    if (Math.abs(f(r)) < 1e-7) return r;
    var lo = -0.999999, hi = 10, flo = f(lo), fhi = f(hi); if (flo * fhi > 0) return ERR("#NUM!");
    for (var k = 0; k < 300; k++) { var mid = (lo + hi) / 2, fm = f(mid); if (flo * fm <= 0) { hi = mid; } else { lo = mid; flo = fm; } }
    return (lo + hi) / 2;
  }
  function xnpvf(r, v, d) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i] / Math.pow(1 + r, (d[i] - d[0]) / 365); return s; }
  /* bonds */
  function bondIn(a) {
    var s = num(a[0]), m = num(a[1]); if (isErr(s)) return s; if (isErr(m)) return m; s = intg(s); m = intg(m);
    return { s: s, m: m };
  }
  function freqOk(f) { return f === 1 || f === 2 || f === 4; }
  function pcdOf(s, m, f) { var eo = eom(m), k = 0, d = m; var step = 12 / f; while (d > s) { k++; d = addM(m, -step * k, eo); } return d; }
  function ncdOf(s, m, f) { var p = pcdOf(s, m, f); return addM(m, 0, false) && (function () { var eo = eom(m), step = 12 / f, k = 0, d = m, prev = m; while (d > s) { prev = d; k++; d = addM(m, -step * k, eo); } return prev; })(); }
  function coupNum(s, m, f) { var eo = eom(m), step = 12 / f, k = 0, d = m; while (d > s) { k++; d = addM(m, -step * k, eo); } return k; }
  function coup(s, m, f, b) {
    var pcd = pcdOf(s, m, f), ncd = ncdOf(s, m, f), N = coupNum(s, m, f);
    var A = daysIn(pcd, s, b), E = b === 1 ? (ncd - pcd) : (b === 3 ? 365 / f : 360 / f);
    var DSC = b === 0 || b === 4 ? E - A : (ncd - s); if (b === 4) DSC = d360eu(s, ncd);
    if (b === 0) DSC = E - A;
    return { pcd: pcd, ncd: ncd, N: N, A: A, E: E, DSC: DSC };
  }
  function priceF(s, m, rate, yld, red, f, b) {
    var c = coup(s, m, f, b), cp = 100 * rate / f, N = c.N, E = c.E, A = c.A, DSC = c.DSC;
    if (N === 1) return (red + cp) / (1 + (DSC / E) * yld / f) - cp * A / E;
    var p = red / Math.pow(1 + yld / f, N - 1 + DSC / E);
    for (var k = 1; k <= N; k++) p += cp / Math.pow(1 + yld / f, k - 1 + DSC / E);
    return p - cp * A / E;
  }
  function yieldF(s, m, rate, pr, red, f, b) {
    var lo = -0.99 * f, hi = 10, g = function (y) { return priceF(s, m, rate, y, red, f, b) - pr; };
    var y0 = rate > 0 ? rate : 0.05, y = y0;
    for (var i = 0; i < 200; i++) { var v = g(y), h = 1e-7, d = (g(y + h) - v) / h; if (!isFinite(d) || d === 0) break; var ny = y - v / d; if (ny <= -f + 1e-6) ny = (y - f) / 2; if (Math.abs(ny - y) < 1e-13) return ny; y = ny; }
    var a = -0.5, bb = 5, ga = g(a), gb = g(bb); if (ga * gb > 0) return ERR("#NUM!");
    for (var k = 0; k < 300; k++) { var md = (a + bb) / 2, gm = g(md); if (ga * gm <= 0) { bb = md; } else { a = md; ga = gm; } }
    return (a + bb) / 2;
  }
  function durF(s, m, rate, yld, f, b) {
    var c = coup(s, m, f, b), cp = 100 * rate / f, N = c.N, DSC = c.DSC, E = c.E, pv = 0, w = 0;
    for (var k = 1; k <= N; k++) { var t = (k - 1 + DSC / E) / f, cf = cp + (k === N ? 100 : 0), d = cf / Math.pow(1 + yld / f, (k - 1 + DSC / E)); pv += d; w += t * d; }
    return w / pv;
  }
  function chkBasis(b) { return b === 0 || b === 1 || b === 2 || b === 3 || b === 4; }
  var D = {
    FV: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; var t = opt(a, 4, 0), pv = opt(a, 3, 0); if (isErr(pv)) return pv; return fvf(v[0], v[1], v[2], pv, t ? 1 : 0); },
    PV: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; var fv = opt(a, 3, 0), t = opt(a, 4, 0); var r = v[0], n = v[1], p = v[2]; if (r === 0) return -(fv + p * n); var q = Math.pow(1 + r, n); return -(fv + p * (1 + r * (t ? 1 : 0)) * (q - 1) / r) / q; },
    PMT: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; var fv = opt(a, 3, 0), t = opt(a, 4, 0); if (v[1] === 0) return ERR("#NUM!"); return pmtf(v[0], v[1], v[2], fv, t ? 1 : 0); },
    IPMT: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var fv = opt(a, 4, 0), t = opt(a, 5, 0); if (v[1] < 1 || v[1] > v[2]) return ERR("#NUM!"); return ipmtf(v[0], v[1], v[2], v[3], fv, t ? 1 : 0); },
    PPMT: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var fv = opt(a, 4, 0), t = (opt(a, 5, 0) ? 1 : 0); if (v[1] < 1 || v[1] > v[2]) return ERR("#NUM!"); return pmtf(v[0], v[2], v[3], fv, t) - ipmtf(v[0], v[1], v[2], v[3], fv, t); },
    NPER: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; var fv = opt(a, 3, 0), t = opt(a, 4, 0) ? 1 : 0, r = v[0], p = v[1], pv = v[2]; if (r === 0) return p === 0 ? ERR("#NUM!") : -(pv + fv) / p; var x = (p * (1 + r * t) - fv * r) / (p * (1 + r * t) + pv * r); if (!(x > 0)) return ERR("#NUM!"); return Math.log(x) / Math.log(1 + r); },
    RATE: function (a) {
      var v = nums(a, 0, 3); if (isErr(v)) return v; var fv = opt(a, 3, 0), t = opt(a, 4, 0) ? 1 : 0, g = opt(a, 5, 0.1), n = v[0], p = v[1], pv = v[2];
      var f = function (r) { return r === 0 ? pv + p * n + fv : pv * Math.pow(1 + r, n) + p * (1 + r * t) * (Math.pow(1 + r, n) - 1) / r + fv; };
      var r = g; for (var i = 0; i < 200; i++) { var y = f(r), h = 1e-7, d = (f(r + h) - y) / h; if (!isFinite(d) || d === 0) break; var nr = r - y / d; if (nr <= -1) nr = (r - 1) / 2; if (Math.abs(nr - r) < 1e-12) return nr; r = nr; }
      return Math.abs(f(r)) < 1e-6 ? r : ERR("#NUM!");
    },
    NPV: function (a) { var r = num(a[0]); if (isErr(r)) return r; if (r === -1) return ERR("#DIV/0!"); return npvf(r, flat(a.slice(1))); },
    IRR: function (a) { var v = vals(a[0]); var g = opt(a, 1, 0.1); if (isErr(g)) return g; return irrf(v, g); },
    MIRR: function (a) { var v = vals(a[0]), fr = num(a[1]), rr = num(a[2]); if (isErr(fr)) return fr; if (isErr(rr)) return rr; var n = v.length, pos = [], neg = []; v.forEach(function (x, i) { pos.push(x > 0 ? x : 0); neg.push(x < 0 ? x : 0); }); if (!v.some(function (x) { return x > 0; }) || !v.some(function (x) { return x < 0; })) return ERR("#DIV/0!"); var np = 0, nn = 0; for (var i = 0; i < n; i++) { np += pos[i] / Math.pow(1 + rr, i); nn += neg[i] / Math.pow(1 + fr, i); } return Math.pow(-np * Math.pow(1 + rr, n) / (nn * (1 + rr)), 1 / (n - 1)) - 1; },
    XNPV: function (a) { var r = num(a[0]); if (isErr(r)) return r; var v = vals(a[1]), d = vals(a[2]); if (v.length !== d.length) return ERR("#NUM!"); return xnpvf(r, v, d); },
    XIRR: function (a) {
      var v = vals(a[0]), d = vals(a[1]), g = opt(a, 2, 0.1); if (v.length !== d.length || !v.length) return ERR("#NUM!"); if (!v.some(function (x) { return x > 0; }) || !v.some(function (x) { return x < 0; })) return ERR("#NUM!");
      var f = function (r) { return xnpvf(r, v, d); }, r = g;
      for (var i = 0; i < 200; i++) { var y = f(r), h = 1e-7, dd = (f(r + h) - y) / h; if (!isFinite(dd) || dd === 0) break; var nr = r - y / dd; if (nr <= -1) nr = (r - 1) / 2; if (Math.abs(nr - r) < 1e-12) return nr; r = nr; }
      return Math.abs(f(r)) < 1e-6 ? r : ERR("#NUM!");
    },
    EFFECT: function (a) { var v = nums(a, 0, 2); if (isErr(v)) return v; var n = intg(v[1]); if (v[0] <= 0 || n < 1) return ERR("#NUM!"); return Math.pow(1 + v[0] / n, n) - 1; },
    NOMINAL: function (a) { var v = nums(a, 0, 2); if (isErr(v)) return v; var n = intg(v[1]); if (v[0] <= 0 || n < 1) return ERR("#NUM!"); return n * (Math.pow(1 + v[0], 1 / n) - 1); },
    SLN: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; return v[2] === 0 ? ERR("#DIV/0!") : (v[0] - v[1]) / v[2]; },
    SYD: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; if (v[2] <= 0 || v[3] < 1 || v[3] > v[2]) return ERR("#NUM!"); return (v[0] - v[1]) * (v[2] - v[3] + 1) * 2 / (v[2] * (v[2] + 1)); },
    DB: function (a) {
      var v = nums(a, 0, 5 - (a.length > 4 ? 0 : 1)); if (isErr(v)) return v; var cost = v[0], sal = v[1], life = v[2], per = v[3], mo = a.length > 4 ? v[4] : 12;
      if (cost < 0 || sal < 0 || life <= 0 || per <= 0 || per > life + 1 || mo < 1 || mo > 12) return ERR("#NUM!"); if (cost === 0) return 0;
      var rate = Math.round((1 - Math.pow(sal / cost, 1 / life)) * 1000) / 1000, tot = 0, d = 0;
      for (var p = 1; p <= per; p++) { if (p === 1) d = cost * rate * mo / 12; else if (p === life + 1) d = (cost - tot) * rate * (12 - mo) / 12; else d = (cost - tot) * rate; if (p < per) tot += d; }
      return d;
    },
    DDB: function (a) {
      var v = nums(a, 0, 4); if (isErr(v)) return v; var f = opt(a, 4, 2); if (isErr(f)) return f; var cost = v[0], sal = v[1], life = v[2], per = v[3];
      if (cost < 0 || sal < 0 || life <= 0 || per <= 0 || per > life || f <= 0) return ERR("#NUM!");
      var bv = cost, d = 0, i = 1; for (; i <= Math.ceil(per); i++) { d = Math.min(bv * f / life, Math.max(0, bv - sal)); if (i < Math.ceil(per)) bv -= d; } return d;
    },
    VDB: function (a) {
      var v = nums(a, 0, 5); if (isErr(v)) return v; var f = opt(a, 5, 2), ns = opt(a, 6, 0); var cost = v[0], sal = v[1], life = v[2], s = v[3], e = v[4];
      if (cost < 0 || sal < 0 || life <= 0 || s < 0 || e < s || e > life || f <= 0) return ERR("#NUM!");
      var bv = cost, tot = 0;
      for (var p = 1; p <= Math.ceil(e); p++) {
        var dd = bv * f / life, sl = (bv - sal) / (life - p + 1), d = ns ? dd : Math.max(dd, sl); d = Math.min(d, Math.max(0, bv - sal));
        var ov = Math.max(0, Math.min(e, p) - Math.max(s, p - 1)); tot += d * ov; bv -= d;
      }
      return tot;
    },
    CUMIPMT: function (a) { var v = nums(a, 0, 6); if (isErr(v)) return v; var r = v[0], n = v[1], pv = v[2], s = intg(v[3]), e = intg(v[4]), t = v[5] ? 1 : 0; if (r <= 0 || n <= 0 || pv <= 0 || s < 1 || e < s || e > n) return ERR("#NUM!"); var tot = 0; for (var i = s; i <= e; i++) tot += ipmtf(r, i, n, pv, 0, t); return tot; },
    CUMPRINC: function (a) { var v = nums(a, 0, 6); if (isErr(v)) return v; var r = v[0], n = v[1], pv = v[2], s = intg(v[3]), e = intg(v[4]), t = v[5] ? 1 : 0; if (r <= 0 || n <= 0 || pv <= 0 || s < 1 || e < s || e > n) return ERR("#NUM!"); var tot = 0, p = pmtf(r, n, pv, 0, t); for (var i = s; i <= e; i++) tot += p - ipmtf(r, i, n, pv, 0, t); return tot; },
    ISPMT: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; return -v[3] * v[0] * (1 - v[1] / v[2]); },
    PDURATION: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; if (v[0] <= 0 || v[1] <= 0 || v[2] <= 0) return ERR("#NUM!"); return (Math.log(v[2]) - Math.log(v[1])) / Math.log(1 + v[0]); },
    RRI: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; if (v[0] <= 0 || v[1] === 0 || v[2] / v[1] < 0) return ERR("#NUM!"); return Math.pow(v[2] / v[1], 1 / v[0]) - 1; },
    FVSCHEDULE: function (a) { var p = num(a[0]); if (isErr(p)) return p; return flat(a.slice(1)).reduce(function (x, r) { return x * (1 + r); }, p); },
    DOLLARDE: function (a) { var v = nums(a, 0, 2); if (isErr(v)) return v; var f = intg(v[1]); if (f < 0) return ERR("#NUM!"); if (f === 0) return ERR("#DIV/0!"); var x = Math.abs(v[0]), i = Math.floor(x), fr = x - i, dg = Math.ceil(Math.log(f) / Math.LN10 - 1e-12); if (f === 10 || f === 100) dg = Math.log(f) / Math.LN10; var r = i + (Math.round(fr * Math.pow(10, dg) * 1e6) / 1e6) / f; return v[0] < 0 ? -r : r; },
    DOLLARFR: function (a) { var v = nums(a, 0, 2); if (isErr(v)) return v; var f = intg(v[1]); if (f < 0) return ERR("#NUM!"); if (f === 0) return ERR("#DIV/0!"); var x = Math.abs(v[0]), i = Math.floor(x), fr = x - i, dg = Math.ceil(Math.log(f) / Math.LN10 - 1e-12); if (f === 10 || f === 100) dg = Math.log(f) / Math.LN10; var r = i + fr * f / Math.pow(10, dg); return v[0] < 0 ? -r : r; },
    DISC: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return (v[3] - v[2]) / v[3] / (daysIn(v[0], v[1], b) / basisYear(v[0], v[1], b)); },
    INTRATE: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return (v[3] - v[2]) / v[2] / (daysIn(v[0], v[1], b) / basisYear(v[0], v[1], b)); },
    RECEIVED: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return v[2] / (1 - v[3] * daysIn(v[0], v[1], b) / basisYear(v[0], v[1], b)); },
    PRICEDISC: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return v[3] - v[2] * v[3] * daysIn(v[0], v[1], b) / basisYear(v[0], v[1], b); },
    YIELDDISC: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return (v[3] - v[2]) / v[2] * basisYear(v[0], v[1], b) / daysIn(v[0], v[1], b); },
    PRICEMAT: function (a) { var v = nums(a, 0, 5); if (isErr(v)) return v; var b = opt(a, 5, 0); if (v[0] >= v[1] || v[2] > v[0] || v[3] < 0 || v[4] < 0 || !chkBasis(b)) return ERR("#NUM!"); var iy = yf(v[2], v[1], b), sy = yf(v[2], v[0], b), dy = yf(v[0], v[1], b); return (100 + iy * v[3] * 100) / (1 + dy * v[4]) - sy * v[3] * 100; },
    YIELDMAT: function (a) { var v = nums(a, 0, 5); if (isErr(v)) return v; var b = opt(a, 5, 0); if (v[0] >= v[1] || v[2] > v[0] || v[3] < 0 || v[4] <= 0 || !chkBasis(b)) return ERR("#NUM!"); var iy = yf(v[2], v[1], b), sy = yf(v[2], v[0], b), dy = yf(v[0], v[1], b); return ((1 + iy * v[3]) - (v[4] / 100 + sy * v[3])) / (v[4] / 100 + sy * v[3]) / dy; },
    ACCRINTM: function (a) { var v = nums(a, 0, 4); if (isErr(v)) return v; var b = opt(a, 4, 0); if (v[0] >= v[1] || v[2] <= 0 || v[3] <= 0 || !chkBasis(b)) return ERR("#NUM!"); return v[3] * v[2] * yf(v[0], v[1], b); },
    TBILLPRICE: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; if (v[0] >= v[1] || v[2] <= 0 || v[1] - v[0] > 365) return ERR("#NUM!"); return 100 * (1 - v[2] * (v[1] - v[0]) / 360); },
    TBILLYIELD: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; if (v[0] >= v[1] || v[2] <= 0 || v[1] - v[0] > 365) return ERR("#NUM!"); return (100 - v[2]) / v[2] * 360 / (v[1] - v[0]); },
    TBILLEQ: function (a) { var v = nums(a, 0, 3); if (isErr(v)) return v; var d = v[1] - v[0]; if (v[0] >= v[1] || v[2] <= 0 || d > 365) return ERR("#NUM!"); if (d <= 182) return 365 * v[2] / (360 - v[2] * d); var p = 100 - v[2] * 100 * d / 360, t = d / 365, x = d / (t * 2 > 1 ? 1 : 1); var A = d / 365 / 2 - 0.25, B = d / 365, C = (p - 100) / p; var q = Math.sqrt(Math.pow(B, 2) - 4 * A * C); return (-B + q) / (2 * A); },
    COUPNUM: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return coupNum(b.s, b.m, f); },
    COUPPCD: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return pcdOf(b.s, b.m, f); },
    COUPNCD: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return ncdOf(b.s, b.m, f); },
    COUPDAYBS: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return coup(b.s, b.m, f, bs).A; },
    COUPDAYS: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return coup(b.s, b.m, f, bs).E; },
    COUPDAYSNC: function (a) { var b = bondIn(a), f = num(a[2]), bs = opt(a, 3, 0); if (isErr(b)) return b; if (isErr(f)) return f; f = intg(f); if (!freqOk(f) || b.s >= b.m || !chkBasis(bs)) return ERR("#NUM!"); return coup(b.s, b.m, f, bs).DSC; },
    PRICE: function (a) { var b = bondIn(a); if (isErr(b)) return b; var v = nums(a, 2, 4); if (isErr(v)) return v; var bs = opt(a, 6, 0), f = intg(v[3]); if (!freqOk(f) || b.s >= b.m || v[0] < 0 || v[1] < 0 || v[2] <= 0 || !chkBasis(bs)) return ERR("#NUM!"); return priceF(b.s, b.m, v[0], v[1], v[2], f, bs); },
    YIELD: function (a) { var b = bondIn(a); if (isErr(b)) return b; var v = nums(a, 2, 4); if (isErr(v)) return v; var bs = opt(a, 6, 0), f = intg(v[3]); if (!freqOk(f) || b.s >= b.m || v[0] < 0 || v[1] <= 0 || v[2] <= 0 || !chkBasis(bs)) return ERR("#NUM!"); return yieldF(b.s, b.m, v[0], v[1], v[2], f, bs); },
    DURATION: function (a) { var b = bondIn(a); if (isErr(b)) return b; var v = nums(a, 2, 3); if (isErr(v)) return v; var bs = opt(a, 5, 0), f = intg(v[2]); if (!freqOk(f) || b.s >= b.m || v[0] < 0 || v[1] < 0 || !chkBasis(bs)) return ERR("#NUM!"); return durF(b.s, b.m, v[0], v[1], f, bs); },
    MDURATION: function (a) { var b = bondIn(a); if (isErr(b)) return b; var v = nums(a, 2, 3); if (isErr(v)) return v; var bs = opt(a, 5, 0), f = intg(v[2]); if (!freqOk(f) || b.s >= b.m || v[0] < 0 || v[1] < 0 || !chkBasis(bs)) return ERR("#NUM!"); return durF(b.s, b.m, v[0], v[1], f, bs) / (1 + v[1] / f); },
    ACCRINT: function (a) {
      var v = nums(a, 0, 6); if (isErr(v)) return v; var bs = opt(a, 6, 0), f = intg(v[5]); if (!freqOk(f) || v[0] >= v[2] || v[3] <= 0 || v[4] <= 0 || !chkBasis(bs)) return ERR("#NUM!");
      return v[4] * v[3] * yf(v[0], v[2], bs);
    },
    AMORLINC: function (a) {
      var v = nums(a, 0, 6); if (isErr(v)) return v; var bs = opt(a, 6, 0), cost = v[0], pu = v[1], fp = v[2], sal = v[3], per = intg(v[4]), rate = v[5];
      if (cost <= 0 || rate <= 0 || per < 0 || pu > fp) return ERR("#NUM!");
      var full = cost * rate, d0 = full * yf(pu, fp, bs), rest = cost - sal;
      if (per === 0) return Math.min(d0, rest); rest -= d0; var d = 0; for (var p = 1; p <= per; p++) { d = Math.min(full, Math.max(0, rest)); rest -= d; } return d;
    },
    AMORDEGRC: function (a) {
      var v = nums(a, 0, 6); if (isErr(v)) return v; var bs = opt(a, 6, 0), cost = v[0], pu = v[1], fp = v[2], sal = v[3], per = intg(v[4]), rate = v[5];
      if (cost <= 0 || rate <= 0 || per < 0 || pu > fp) return ERR("#NUM!");
      var life = 1 / rate, co = life < 3 ? 1 : life < 5 ? 1.5 : life <= 6 ? 2 : 2.5; rate *= co;
      var n0 = Math.round(yf(pu, fp, bs) * rate * cost); cost -= n0; var rest = cost - sal;
      if (per === 0) return n0;
      for (var n = 0; n < per; n++) { var d = Math.round(rate * cost); rest -= d; if (rest < 0) { var left = per - n; return left <= 1 ? Math.round(cost * 0.5) : 0; } cost -= d; if (n === per - 1) return d; }
      return 0;
    }
  };
  FX.ext(D);
})(typeof window !== "undefined" ? window : globalThis);
