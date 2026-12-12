/* Engineering functions for the Excel engine. */
(function (root) {
  "use strict";
  var FX = root.FX || (typeof module !== "undefined" && module.exports && require("./fx.js"));
  var H = FX.H, num = H.num, ERR = H.ERR, isErr = H.isErr;
  function txt(v) { return v == null ? "" : String(v); }
  /* base conversion with 10-digit two's complement */
  function parseBase(s, b) {
    s = txt(s).trim().toUpperCase(); if (s === "") s = "0"; if (s.length > 10) return ERR("#NUM!");
    var dg = "0123456789ABCDEF".slice(0, b); for (var i = 0; i < s.length; i++) if (dg.indexOf(s[i]) < 0) return ERR("#NUM!");
    var v = parseInt(s, b), bits = b === 2 ? 10 : b === 8 ? 30 : 40;
    if (s.length === 10 && v >= Math.pow(2, bits - 1)) v -= Math.pow(2, bits);
    return v;
  }
  function fmtBase(v, b, places, from) {
    var lim = { 2: 512, 8: 536870912, 16: 549755813888 }[b];
    if (v < -lim || v >= lim) return ERR("#NUM!");
    var s; if (v < 0) { s = (Math.pow(b === 2 ? 2 : b === 8 ? 8 : 16, 10) + v).toString(b).toUpperCase(); places = null; } else s = v.toString(b).toUpperCase();
    if (places != null) { if (places < s.length || places > 10 || places < 1) return ERR("#NUM!"); while (s.length < places) s = "0" + s; }
    return s;
  }
  function conv(from, to) {
    return function (a) {
      var v; if (from === 10) { v = num(a[0]); if (isErr(v)) return v; v = Math.trunc(v); } else { v = parseBase(a[0], from); if (isErr(v)) return v; }
      if (to === 10) return v; var pl = a.length > 1 ? num(a[1]) : null; if (pl != null && isErr(pl)) return pl; if (pl != null) pl = Math.trunc(pl);
      return fmtBase(v, to, pl);
    };
  }
  function bitArgs(a) { var x = num(a[0]), y = num(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; if (x < 0 || y < 0 || x !== Math.floor(x) || y !== Math.floor(y) || x > 281474976710655 || y > 281474976710655) return ERR("#NUM!"); return [x, y]; }
  function bitop(f) { return function (a) { var p = bitArgs(a); if (isErr(p)) return p; var x = p[0], y = p[1], r = 0, m = 1; for (var i = 0; i < 48; i++) { var bx = Math.floor(x / m) % 2, by = Math.floor(y / m) % 2; if (f(bx, by)) r += m; m *= 2; } return r; }; }
  /* complex numbers */
  function pc(v) {
    if (typeof v === "number") return { re: v, im: 0, u: "i" };
    var s = txt(v).replace(/\s/g, ""); if (s === "") return { re: 0, im: 0, u: "i" };
    var NUMR = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?$/i;
    var last = s.slice(-1).toLowerCase();
    if (last !== "i" && last !== "j") return NUMR.test(s) ? { re: parseFloat(s), im: 0, u: "i" } : ERR("#NUM!");
    var body = s.slice(0, -1), sp = -1;
    for (var k = body.length - 1; k > 0; k--) { var c = body[k]; if ((c === "+" || c === "-") && !/[eE]/.test(body[k - 1])) { sp = k; break; } }
    var reS = sp > 0 ? body.slice(0, sp) : "", imS = sp > 0 ? body.slice(sp) : body;
    var re = 0; if (reS !== "") { if (!NUMR.test(reS)) return ERR("#NUM!"); re = parseFloat(reS); }
    var im; if (imS === "" || imS === "+") im = 1; else if (imS === "-") im = -1; else { if (!NUMR.test(imS)) return ERR("#NUM!"); im = parseFloat(imS); }
    return { re: re, im: im, u: last };
  }
  function p15(x) { var r = Number(x.toPrecision(14)); if (Math.abs(r) < 1e-14) r = 0; return r; }
  function cs(re, im, u) {
    u = u || "i"; var r = p15(re), i = p15(im);
    if (i === 0) return String(r); var is = i === 1 ? "" : i === -1 ? "-" : String(i);
    if (r === 0) return is + u; return String(r) + (i > 0 ? "+" : "") + is + u;
  }
  function C1(f) { return function (a) { var z = pc(a[0]); if (isErr(z)) return z; var r = f(z.re, z.im); if (isErr(r)) return r; return cs(r[0], r[1], z.u); }; }
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; if (d === 0) return ERR("#NUM!"); return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
  function cexp(x, y) { var e = Math.exp(x); return [e * Math.cos(y), e * Math.sin(y)]; }
  function cln(x, y) { return [Math.log(Math.hypot(x, y)), Math.atan2(y, x)]; }
  function csin(x, y) { return [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)]; }
  function ccos(x, y) { return [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)]; }
  function csinh(x, y) { return [Math.sinh(x) * Math.cos(y), Math.cosh(x) * Math.sin(y)]; }
  function ccosh(x, y) { return [Math.cosh(x) * Math.cos(y), Math.sinh(x) * Math.sin(y)]; }
  function erf(x) {
    var t = Math.abs(x), r;
    if (t < 3) { var s = t, term = t, n = 0; do { n++; term *= -t * t / n; var add = term / (2 * n + 1); s += add; } while (Math.abs(add) > 1e-17 && n < 200); r = 2 / Math.sqrt(Math.PI) * s; }
    else { var f = 0; for (var k = 60; k >= 1; k--) f = k / 2 / (t + f); r = 1 - Math.exp(-t * t) / Math.sqrt(Math.PI) / (t + f); }
    return x < 0 ? -r : r;
  }
  function erfc(x) { if (x < 3) return 1 - erf(x); var f = 0; for (var k = 60; k >= 1; k--) f = k / 2 / (x + f); return Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f); }
  var CONV = {
    mass: { g: 1, sg: 6.85217658567918E-05, lbm: 2.20462262184878E-03, u: 6.02214179421676E+23, ozm: 3.52739619495804E-02, grain: 15.4323583529414, cwt: 2.20462262184878E-05, shweight: 2.20462262184878E-05, uk_cwt: 1.96841305522212E-05, lcwt: 1.96841305522212E-05, hweight: 1.96841305522212E-05, stone: 1.57473044417770E-04, ton: 1.10231131092439E-06, uk_ton: 9.84206527611061E-07, LTON: 9.84206527611061E-07, brton: 9.84206527611061E-07 },
    distance: { m: 1, mi: 6.21371192237334E-04, Nmi: 5.39956803455724E-04, in: 39.3700787401575, ft: 3.28083989501312, yd: 1.09361329833771, ang: 10000000000, ell: 0.87489063867016, ly: 1.05700083402462E-16, parsec: 3.24077928966473E-17, pc: 3.24077928966473E-17, Pica: 2834.64566929134, pica: 236.220472440945, survey_mi: 6.21369949494950E-04 },
    time: { yr: 1, day: 365.25, d: 365.25, hr: 8766, mn: 525960, min: 525960, sec: 31557600, s: 31557600 },
    pressure: { Pa: 1, p: 1, atm: 9.86923266716013E-06, at: 9.86923266716013E-06, mmHg: 7.50061682704170E-03, psi: 1.45037737730209E-04, Torr: 7.50061682704170E-03 },
    force: { N: 1, dyn: 100000, dy: 100000, lbf: 0.224808923655339, pond: 101.971621297793 },
    energy: { J: 1, e: 9999995.19343231, c: 0.239006249473467, cal: 0.238846190642017, eV: 6.24145700000000E+18, ev: 6.24145700000000E+18, HPh: 3.72506430801000E-07, hh: 3.72506430801000E-07, Wh: 2.77777916238711E-04, wh: 2.77777916238711E-04, flb: 23.7304222192651, BTU: 9.47815067349015E-04, btu: 9.47815067349015E-04 },
    power: { W: 1, w: 1, HP: 1.34102006031908E-03, h: 1.34102006031908E-03, PS: 1.35962161730390E-03 },
    magnetism: { T: 1, ga: 10000 },
    liquid: { tsp: 202.884136211058, tbs: 67.6280454036860, oz: 33.8140227018430, cup: 4.22675283773038, pt: 2.11337641886519, us_pt: 2.11337641886519, uk_pt: 1.75975398639270, qt: 1.05668820943259, uk_qt: 0.879876993196351, gal: 0.264172052358148, uk_gal: 0.219969248299088, l: 1, L: 1, lt: 1, ang3: 1.0E+27, ang_3: 1.0E+27, barrel: 6.28981077043211E-03, bushel: 2.83775932584017E-02, regton: 3.53146667214886E-04, GRT: 3.53146667214886E-04, Schooner: 2.11337641886519, Middy: 3.51950797278540, Glass: 4.22675283773038, Sixpack: 0.70445, Humpty: 0.0000, m3: 1.0E-03, mi3: 2.39912758578928E-13, Nmi3: 1.57425248360437E-13, in3: 61.0237440947323, ft3: 3.53146667214886E-02, yd3: 1.30795061931439E-03, ly3: 1.17987536E-51, MTON: 8.82866668037215E-04, tspm: 200, uk_gal2: 0.219969248299088 }
  };
  var PFX = { Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, e: 1e1, da: 1e1, d: 1e-1, c: 1e-2, m: 1e-3, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18, z: 1e-21, y: 1e-24 };
  var NOPREFIX_METRIC = { g: 1, sg: 0, m: 1, Pa: 1, p: 1, N: 1, dyn: 1, dy: 1, J: 1, e: 1, c: 0, cal: 0, eV: 1, ev: 1, Wh: 1, wh: 1, W: 1, w: 1, T: 1, ga: 1, l: 1, L: 1, lt: 1, sec: 1, s: 1, ang: 1, pc: 1, parsec: 1, atm: 1, at: 1, mmHg: 1, ann: 0, u: 1, uk: 0 };
  function findUnit(u) {
    for (var cat in CONV) if (Object.prototype.hasOwnProperty.call(CONV[cat], u)) return { cat: cat, f: CONV[cat][u], m: 1 };
    if (u.length > 1) { var p = u.slice(0, 2) === "da" ? "da" : u[0]; if (PFX[p]) { var rest = u.slice(p.length); for (var c2 in CONV) if (Object.prototype.hasOwnProperty.call(CONV[c2], rest) && NOPREFIX_METRIC[rest]) return { cat: c2, f: CONV[c2][rest], m: PFX[p] }; } }
    return null;
  }
  function convert(v, from, to) {
    if (from === "C" || from === "cel" || from === "F" || from === "fah" || from === "K" || from === "kel" || from === "Rank" || from === "Reau") {
      var tmap = { C: "C", cel: "C", F: "F", fah: "F", K: "K", kel: "K", Rank: "R", Reau: "Re" }, ta = tmap[from], tb = tmap[to]; if (!tb) return ERR("#N/A");
      var k = ta === "C" ? v + 273.15 : ta === "F" ? (v - 32) * 5 / 9 + 273.15 : ta === "K" ? v : ta === "R" ? v * 5 / 9 : v * 1.25 + 273.15;
      return tb === "C" ? k - 273.15 : tb === "F" ? (k - 273.15) * 9 / 5 + 32 : tb === "K" ? k : tb === "R" ? k * 9 / 5 : (k - 273.15) * 0.8;
    }
    var a = findUnit(from), b = findUnit(to); if (!a || !b || a.cat !== b.cat) return ERR("#N/A");
    var cat = a.cat, am = a.m, bm = b.m;
    if (cat === "distance" && !NOPREFIX_METRIC[from.replace(/^(da|[YZEPTGMkhedcmunpfazy])/, "")] && am !== 1 && false) return ERR("#N/A");
    return v / am / a.f * b.f / bm * (1) ;
  }
  var D = {
    BIN2DEC: conv(2, 10), BIN2HEX: conv(2, 16), BIN2OCT: conv(2, 8), DEC2BIN: conv(10, 2), DEC2HEX: conv(10, 16), DEC2OCT: conv(10, 8),
    HEX2BIN: conv(16, 2), HEX2DEC: conv(16, 10), HEX2OCT: conv(16, 8), OCT2BIN: conv(8, 2), OCT2DEC: conv(8, 10), OCT2HEX: conv(8, 16),
    BITAND: bitop(function (x, y) { return x && y; }), BITOR: bitop(function (x, y) { return x || y; }), BITXOR: bitop(function (x, y) { return x !== y; }),
    BITLSHIFT: function (a) { var x = num(a[0]), s = num(a[1]); if (isErr(x)) return x; if (isErr(s)) return s; if (x < 0 || x !== Math.floor(x) || Math.abs(s) > 53) return ERR("#NUM!"); var r = s >= 0 ? x * Math.pow(2, s) : Math.floor(x / Math.pow(2, -s)); return r > 281474976710655 ? ERR("#NUM!") : r; },
    BITRSHIFT: function (a) { var x = num(a[0]), s = num(a[1]); if (isErr(x)) return x; if (isErr(s)) return s; if (x < 0 || x !== Math.floor(x) || Math.abs(s) > 53) return ERR("#NUM!"); var r = s >= 0 ? Math.floor(x / Math.pow(2, s)) : x * Math.pow(2, -s); return r > 281474976710655 ? ERR("#NUM!") : r; },
    DELTA: function (a) { var x = num(a[0]), y = a.length > 1 ? num(a[1]) : 0; if (isErr(x)) return x; if (isErr(y)) return y; return x === y ? 1 : 0; },
    GESTEP: function (a) { var x = num(a[0]), y = a.length > 1 ? num(a[1]) : 0; if (isErr(x)) return x; if (isErr(y)) return y; return x >= y ? 1 : 0; },
    ERF: function (a) { var x = num(a[0]); if (isErr(x)) return x; if (a.length > 1) { var y = num(a[1]); if (isErr(y)) return y; return erf(y) - erf(x); } return erf(x); },
    "ERF.PRECISE": function (a) { var x = num(a[0]); return isErr(x) ? x : erf(x); },
    ERFC: function (a) { var x = num(a[0]); return isErr(x) ? x : (x >= 0 ? erfc(x) : 2 - erfc(-x)); },
    "ERFC.PRECISE": function (a) { var x = num(a[0]); return isErr(x) ? x : (x >= 0 ? erfc(x) : 2 - erfc(-x)); },
    CONVERT: function (a) { var v = num(a[0]); if (isErr(v)) return v; return convert(v, txt(a[1]), txt(a[2])); },
    COMPLEX: function (a) { var r = num(a[0]), i = num(a[1]); if (isErr(r)) return r; if (isErr(i)) return i; var u = a.length > 2 ? txt(a[2]) : "i"; if (u !== "i" && u !== "j") return ERR("#VALUE!"); return cs(r, i, u); },
    IMREAL: function (a) { var z = pc(a[0]); return isErr(z) ? z : z.re; },
    IMAGINARY: function (a) { var z = pc(a[0]); return isErr(z) ? z : z.im; },
    IMABS: function (a) { var z = pc(a[0]); return isErr(z) ? z : Math.hypot(z.re, z.im); },
    IMARGUMENT: function (a) { var z = pc(a[0]); if (isErr(z)) return z; return z.re === 0 && z.im === 0 ? ERR("#DIV/0!") : Math.atan2(z.im, z.re); },
    IMCONJUGATE: C1(function (x, y) { return [x, -y]; }),
    IMEXP: C1(cexp), IMLN: C1(function (x, y) { return x === 0 && y === 0 ? ERR("#NUM!") : cln(x, y); }),
    IMLOG10: C1(function (x, y) { if (x === 0 && y === 0) return ERR("#NUM!"); var l = cln(x, y); return [l[0] / Math.LN10, l[1] / Math.LN10]; }),
    IMLOG2: C1(function (x, y) { if (x === 0 && y === 0) return ERR("#NUM!"); var l = cln(x, y); return [l[0] / Math.LN2, l[1] / Math.LN2]; }),
    IMSIN: C1(csin), IMCOS: C1(ccos), IMSINH: C1(csinh), IMCOSH: C1(ccosh),
    IMTAN: C1(function (x, y) { return cdiv(csin(x, y), ccos(x, y)); }), IMCOT: C1(function (x, y) { return cdiv(ccos(x, y), csin(x, y)); }),
    IMSEC: C1(function (x, y) { return cdiv([1, 0], ccos(x, y)); }), IMCSC: C1(function (x, y) { return cdiv([1, 0], csin(x, y)); }),
    IMSECH: C1(function (x, y) { return cdiv([1, 0], ccosh(x, y)); }), IMCSCH: C1(function (x, y) { return cdiv([1, 0], csinh(x, y)); }),
    IMSQRT: C1(function (x, y) { var r = Math.hypot(x, y), t = Math.atan2(y, x); return [Math.sqrt(r) * Math.cos(t / 2), Math.sqrt(r) * Math.sin(t / 2)]; }),
    IMPOWER: function (a) { var z = pc(a[0]); if (isErr(z)) return z; var n = num(a[1]); if (isErr(n)) return n; if (z.re === 0 && z.im === 0) return n > 0 ? "0" : ERR("#NUM!"); var r = Math.pow(Math.hypot(z.re, z.im), n), t = Math.atan2(z.im, z.re) * n; return cs(r * Math.cos(t), r * Math.sin(t), z.u); },
    IMSUM: function (a) { var re = 0, im = 0, u = "i"; for (var i = 0; i < a.length; i++) { var z = pc(a[i]); if (isErr(z)) return z; re += z.re; im += z.im; u = z.u; } return cs(re, im, u); },
    IMSUB: function (a) { var x = pc(a[0]), y = pc(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; return cs(x.re - y.re, x.im - y.im, x.u); },
    IMPRODUCT: function (a) { var p = [1, 0], u = "i"; for (var i = 0; i < a.length; i++) { var z = pc(a[i]); if (isErr(z)) return z; p = cmul(p, [z.re, z.im]); u = z.u; } return cs(p[0], p[1], u); },
    IMDIV: function (a) { var x = pc(a[0]), y = pc(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; var r = cdiv([x.re, x.im], [y.re, y.im]); if (isErr(r)) return r; return cs(r[0], r[1], x.u); },
    BESSELJ: function (a) { var x = num(a[0]), n = num(a[1]); if (isErr(x)) return x; if (isErr(n)) return n; n = Math.floor(n); if (n < 0) return ERR("#NUM!"); var s = 0, term = Math.pow(x / 2, n); for (var k = 0, f = 1; k <= n; k++) f *= (k === 0 ? 1 : k); term /= f; s = term; for (var m = 1; m < 120; m++) { term *= -(x * x / 4) / (m * (m + n)); s += term; if (Math.abs(term) < 1e-18) break; } return s; },
    BESSELI: function (a) { var x = num(a[0]), n = num(a[1]); if (isErr(x)) return x; if (isErr(n)) return n; n = Math.floor(n); if (n < 0) return ERR("#NUM!"); var f = 1; for (var k = 2; k <= n; k++) f *= k; var term = Math.pow(x / 2, n) / f, s = term; for (var m = 1; m < 200; m++) { term *= (x * x / 4) / (m * (m + n)); s += term; if (Math.abs(term) < 1e-18 * Math.abs(s)) break; } return s; }
  };
  FX.ext(D);
})(typeof window !== "undefined" ? window : globalThis);
