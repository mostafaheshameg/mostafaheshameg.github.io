/* Text, info, lookup/array, matrix and database extensions for the Excel engine. */
(function (root) {
  "use strict";
  var FX = root.FX || (typeof module !== "undefined" && module.exports && require("./fx.js"));
  var H = FX.H, num = H.num, ERR = H.ERR, isErr = H.isErr;
  var D = {};
  function colN(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
  function colL(n) { var s = ""; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function parseA(a) { var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(a); return m ? { c: colN(m[1]), r: +m[2] } : null; }
  /* 2-D table from a range argument: array of rows, raw cell values */
  function tbl(arg) {
    if (!arg || !arg.map || !arg.a) return null;
    var p = parseA(arg.a), q = parseA(arg.b), rows = [];
    for (var r = p.r; r <= q.r; r++) { var row = []; for (var c = p.c; c <= q.c; c++) { var v = arg.map[colL(c) + r]; row.push(v === undefined ? "" : v); } rows.push(row); }
    return rows;
  }
  function tblOrScalar(arg) { var t = tbl(arg); if (t) return t; return [[arg]]; }
  function txt(v) { if (v === true) return "TRUE"; if (v === false) return "FALSE"; return v == null ? "" : String(v); }
  /* ---------------- text ---------------- */
  D.CODE = function (a) { var s = txt(a[0]); if (!s) return ERR("#VALUE!"); return s.charCodeAt(0); };
  D.UNICODE = function (a) { var s = txt(a[0]); if (!s) return ERR("#VALUE!"); return s.codePointAt(0); };
  function group(n) { var neg = n < 0, s = Math.abs(n).toFixed(0); return s; }
  function fmtFixed(v, dec, commas) {
    var neg = v < 0, f = Math.pow(10, dec);
    var r = dec >= 0 ? Math.round(Math.abs(v) * f + 1e-9) / f : Math.round(Math.abs(v) / Math.pow(10, -dec)) * Math.pow(10, -dec);
    var s = r.toFixed(Math.max(dec, 0)), parts = s.split(".");
    if (commas) parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return { neg: neg && r !== 0, s: parts.join(".") };
  }
  D.FIXED = function (a) { var v = num(a[0]); if (isErr(v)) return v; var d = a.length > 1 ? Math.trunc(num(a[1])) : 2, nc = a.length > 2 && num(a[2]) !== 0; var o = fmtFixed(v, d, !nc); return (o.neg ? "-" : "") + o.s; };
  D.DOLLAR = function (a) { var v = num(a[0]); if (isErr(v)) return v; var d = a.length > 1 ? Math.trunc(num(a[1])) : 2; var o = fmtFixed(v, d, true); return o.neg ? "-$" + o.s : "$" + o.s; };
  D.VALUETOTEXT = function (a) { var v = a[0], f = a.length > 1 ? num(a[1]) : 0; if (isErr(v)) return v.err; if (typeof v === "string") return f === 1 ? '"' + v + '"' : v; return txt(v); };
  D.ARRAYTOTEXT = function (a) {
    var f = a.length > 1 ? num(a[1]) : 0, t = tblOrScalar(a[0]);
    var items = t.map(function (r) { return r.map(function (v) { return typeof v === "string" && f === 1 ? '"' + v + '"' : txt(v); }); });
    if (f === 1) return "{" + items.map(function (r) { return r.join(","); }).join(";") + "}";
    return items.map(function (r) { return r.join(", "); }).join(", ");
  };
  ["LENB", "LEFTB", "RIGHTB", "MIDB", "FINDB", "SEARCHB", "REPLACEB"].forEach(function (b) {
    var base = b.slice(0, -1);
    D[b] = function (a) { var f = FX.FUNCS && FX.FUNCS[base]; return f ? f(a) : ERR("#NAME?"); };
  });
  D.ASC = function (a) { return txt(a[0]); };
  D.DBCS = function (a) { return txt(a[0]); };
  function rx(p, ci) { try { return new RegExp(p, (ci ? "i" : "") + "u"); } catch (e) { return null; } }
  D.REGEXTEST = function (a) { var r = rx(txt(a[1]), a.length > 2 && num(a[2]) === 1); if (!r) return ERR("#VALUE!"); return r.test(txt(a[0])); };
  D.REGEXEXTRACT = function (a) {
    var s = txt(a[0]), mode = a.length > 2 ? num(a[2]) : 0, r0 = rx(txt(a[1]), a.length > 3 && num(a[3]) === 1); if (!r0) return ERR("#VALUE!");
    if (mode === 0) { var m = r0.exec(s); return m ? m[0] : ERR("#N/A"); }
    var g = new RegExp(r0.source, r0.flags + "g"), out = [], m2;
    if (mode === 1) { while ((m2 = g.exec(s))) { out.push([m2[0]]); if (m2[0] === "") g.lastIndex++; } return out.length ? { spill: out } : ERR("#N/A"); }
    var m3 = r0.exec(s); if (!m3) return ERR("#N/A"); return { spill: [m3.slice(1)] };
  };
  D.REGEXREPLACE = function (a) {
    var s = txt(a[0]), r0 = rx(txt(a[1]), a.length > 4 && num(a[4]) === 1); if (!r0) return ERR("#VALUE!");
    var occ = a.length > 3 ? num(a[3]) : 0, rep = txt(a[2]).replace(/\$(\d)/g, "$$$1"), n = 0;
    var g = new RegExp(r0.source, r0.flags + "g");
    return s.replace(g, function () { n++; var m = Array.prototype.slice.call(arguments); if (occ === 0 || n === occ) { return rep.replace(/\$(\d)/g, function (_, d) { return m[+d] === undefined ? "" : m[+d]; }); } return m[0]; });
  };
  /* ---------------- info / logic ---------------- */
  function intOf(v) { var n = num(v); return isErr(n) ? n : Math.trunc(n); }
  D.ISEVEN = function (a) { if (typeof a[0] === "string" && a[0] !== "" && isNaN(Number(a[0]))) return ERR("#VALUE!"); var n = intOf(a[0]); return isErr(n) ? n : n % 2 === 0; };
  D.ISODD = function (a) { if (typeof a[0] === "string" && a[0] !== "" && isNaN(Number(a[0]))) return ERR("#VALUE!"); var n = intOf(a[0]); return isErr(n) ? n : Math.abs(n % 2) === 1; };
  D.ISLOGICAL = function (a) { return typeof a[0] === "boolean"; };
  D.ISNONTEXT = function (a) { return typeof a[0] !== "string" || a[0] === ""; };
  D.TYPE = function (a) { var v = a[0]; if (isErr(v)) return 16; if (v && v.list) return 64; if (typeof v === "number") return 1; if (typeof v === "boolean") return 4; return 2; };
  D.SHEET = function () { return 1; };
  D.SHEETS = function () { return 1; };
  D.TRUE = function () { return true; };
  D.FALSE = function () { return false; };
  /* ---------------- lookup & array shaping ---------------- */
  D.ROW = function (a) { if (!a[0] || !a[0].a) return ERR("#VALUE!"); var p = parseA(a[0].a), q = parseA(a[0].b); if (p.r === q.r) return p.r; var o = []; for (var r = p.r; r <= q.r; r++) o.push([r]); return { spill: o }; };
  D.COLUMN = function (a) { if (!a[0] || !a[0].a) return ERR("#VALUE!"); var p = parseA(a[0].a), q = parseA(a[0].b); if (p.c === q.c) return p.c; var o = []; for (var c = p.c; c <= q.c; c++) o.push(c); return { spill: [o] }; };
  D.ROWS = function (a) { var t = tbl(a[0]); return t ? t.length : 1; };
  D.COLUMNS = function (a) { var t = tbl(a[0]); return t ? t[0].length : 1; };
  D.AREAS = function () { return 1; };
  D.ADDRESS = function (a) {
    var r = num(a[0]), c = num(a[1]); if (isErr(r)) return r; if (isErr(c)) return c; var t = a.length > 2 ? num(a[2]) : 1; if (r < 1 || c < 1 || t < 1 || t > 4) return ERR("#VALUE!");
    var a1 = a.length > 3 ? num(a[3]) !== 0 : true, cl = colL(c);
    if (!a1) return "R" + (t === 1 || t === 2 ? r : "[" + r + "]") + "C" + (t === 1 || t === 3 ? c : "[" + c + "]");
    return ((t === 1 || t === 3) ? "$" : "") + cl + ((t === 1 || t === 2) ? "$" : "") + r;
  };
  function blk(arg) { var t = tbl(arg); return t ? t : (arg && arg.spill ? arg.spill : [[arg]]); }
  D.VSTACK = function (a) { var out = [], w = 0, bs = a.map(blk); bs.forEach(function (b) { w = Math.max(w, b[0].length); }); bs.forEach(function (b) { b.forEach(function (r) { var row = r.slice(); while (row.length < w) row.push(ERR("#N/A")); out.push(row); }); }); return { spill: out }; };
  D.HSTACK = function (a) { var bs = a.map(blk), h = 0, out = []; bs.forEach(function (b) { h = Math.max(h, b.length); }); for (var i = 0; i < h; i++) { var row = []; bs.forEach(function (b) { var w = b[0].length; for (var j = 0; j < w; j++) row.push(i < b.length ? b[i][j] : ERR("#N/A")); }); out.push(row); } return { spill: out }; };
  function flatTbl(arg, byCol, ignore) {
    var t = blk(arg), out = [], R = t.length, C = t[0].length;
    function ok(v) { if (ignore === 1 || ignore === 3) { if (v === "" || v == null) return false; } if (ignore === 2 || ignore === 3) { if (isErr(v)) return false; } return true; }
    if (byCol) { for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) if (ok(t[r][c])) out.push(t[r][c]); }
    else { for (var r2 = 0; r2 < R; r2++) for (var c2 = 0; c2 < C; c2++) if (ok(t[r2][c2])) out.push(t[r2][c2]); }
    return out;
  }
  D.TOCOL = function (a) { var ig = a.length > 1 ? num(a[1]) : 0, bc = a.length > 2 && num(a[2]) !== 0; var f = flatTbl(a[0], bc, ig); return f.length ? { spill: f.map(function (v) { return [v]; }) } : ERR("#CALC!"); };
  D.TOROW = function (a) { var ig = a.length > 1 ? num(a[1]) : 0, bc = a.length > 2 && num(a[2]) !== 0; var f = flatTbl(a[0], bc, ig); return f.length ? { spill: [f] } : ERR("#CALC!"); };
  D.WRAPROWS = function (a) { var f = flatTbl(a[0], false, 0), n = num(a[1]); if (isErr(n)) return n; if (n < 1) return ERR("#NUM!"); var pad = a.length > 2 ? a[2] : ERR("#N/A"), out = []; for (var i = 0; i < f.length; i += n) { var row = f.slice(i, i + n); while (row.length < n) row.push(pad); out.push(row); } return { spill: out }; };
  D.WRAPCOLS = function (a) { var f = flatTbl(a[0], false, 0), n = num(a[1]); if (isErr(n)) return n; if (n < 1) return ERR("#NUM!"); var pad = a.length > 2 ? a[2] : ERR("#N/A"), cols = []; for (var i = 0; i < f.length; i += n) { var col = f.slice(i, i + n); while (col.length < n) col.push(pad); cols.push(col); } var out = []; for (var r = 0; r < n; r++) out.push(cols.map(function (c) { return c[r]; })); return { spill: out }; };
  D.EXPAND = function (a) { var t = blk(a[0]), R = num(a[1]), C = a.length > 2 && a[2] !== "" && a[2] != null ? num(a[2]) : t[0].length; if (isErr(R)) return R; if (isErr(C)) return C; if (R < t.length || C < t[0].length) return ERR("#VALUE!"); var pad = a.length > 3 ? a[3] : ERR("#N/A"), out = []; for (var i = 0; i < R; i++) { var row = []; for (var j = 0; j < C; j++) row.push(i < t.length && j < t[0].length ? t[i][j] : pad); out.push(row); } return { spill: out }; };
  /* ---------------- matrix ---------------- */
  function numTbl(arg) { var t = tbl(arg); if (!t) { var n = num(arg); return isErr(n) ? n : [[n]]; } for (var i = 0; i < t.length; i++) for (var j = 0; j < t[0].length; j++) { if (typeof t[i][j] !== "number") return ERR("#VALUE!"); } return t; }
  function det(m) { var n = m.length, a = m.map(function (r) { return r.slice(); }), d = 1; for (var i = 0; i < n; i++) { var p = i; for (var r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; if (Math.abs(a[p][i]) < 1e-12) return 0; if (p !== i) { var t = a[p]; a[p] = a[i]; a[i] = t; d = -d; } d *= a[i][i]; for (var r2 = i + 1; r2 < n; r2++) { var f = a[r2][i] / a[i][i]; for (var c = i; c < n; c++) a[r2][c] -= f * a[i][c]; } } return d; }
  D.MDETERM = function (a) { var m = numTbl(a[0]); if (isErr(m)) return m; if (m.length !== m[0].length) return ERR("#VALUE!"); return det(m); };
  D.MINVERSE = function (a) {
    var m = numTbl(a[0]); if (isErr(m)) return m; var n = m.length; if (n !== m[0].length) return ERR("#VALUE!");
    var A = m.map(function (r, i) { return r.slice().concat(r.map(function (_, j) { return i === j ? 1 : 0; })); });
    for (var i = 0; i < n; i++) { var p = i; for (var r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; if (Math.abs(A[p][i]) < 1e-12) return ERR("#NUM!"); var t = A[p]; A[p] = A[i]; A[i] = t; var d = A[i][i]; for (var c = 0; c < 2 * n; c++) A[i][c] /= d; for (var r2 = 0; r2 < n; r2++) if (r2 !== i) { var f = A[r2][i]; for (var c2 = 0; c2 < 2 * n; c2++) A[r2][c2] -= f * A[i][c2]; } }
    return { spill: A.map(function (r) { return r.slice(n); }) };
  };
  D.MMULT = function (a) { var x = numTbl(a[0]), y = numTbl(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; if (x[0].length !== y.length) return ERR("#VALUE!"); var out = []; for (var i = 0; i < x.length; i++) { var row = []; for (var j = 0; j < y[0].length; j++) { var s = 0; for (var k = 0; k < y.length; k++) s += x[i][k] * y[k][j]; row.push(s); } out.push(row); } return { spill: out }; };
  D.MUNIT = function (a) { var n = Math.trunc(num(a[0])); if (isErr(n) || n < 1) return ERR("#VALUE!"); var out = []; for (var i = 0; i < n; i++) { var row = []; for (var j = 0; j < n; j++) row.push(i === j ? 1 : 0); out.push(row); } return { spill: out }; };
  D.SEQUENCE = function (a) { var R = Math.trunc(num(a[0])), C = a.length > 1 && a[1] !== "" ? Math.trunc(num(a[1])) : 1, s = a.length > 2 ? num(a[2]) : 1, st = a.length > 3 ? num(a[3]) : 1; if (isErr(R) || isErr(C) || isErr(s) || isErr(st)) return ERR("#VALUE!"); if (R < 1 || C < 1) return ERR("#CALC!"); var out = [], k = 0; for (var i = 0; i < R; i++) { var row = []; for (var j = 0; j < C; j++) row.push(s + st * k++); out.push(row); } return { spill: out }; };
  D.RAND = function () { return Math.random(); };
  D.RANDBETWEEN = function (a) { var lo = Math.ceil(num(a[0])), hi = Math.floor(num(a[1])); if (isErr(lo)) return lo; if (isErr(hi)) return hi; if (lo > hi) return ERR("#NUM!"); return lo + Math.floor(Math.random() * (hi - lo + 1)); };
  D.RANDARRAY = function (a) { var R = a.length > 0 && a[0] !== "" ? Math.trunc(num(a[0])) : 1, C = a.length > 1 && a[1] !== "" ? Math.trunc(num(a[1])) : 1, lo = a.length > 2 ? num(a[2]) : 0, hi = a.length > 3 ? num(a[3]) : 1, wh = a.length > 4 && num(a[4]) !== 0; if (R < 1 || C < 1 || lo > hi) return ERR("#VALUE!"); var out = []; for (var i = 0; i < R; i++) { var row = []; for (var j = 0; j < C; j++) row.push(wh ? Math.ceil(lo) + Math.floor(Math.random() * (Math.floor(hi) - Math.ceil(lo) + 1)) : lo + Math.random() * (hi - lo)); out.push(row); } return { spill: out }; };
  /* ---------------- database ---------------- */
  function critMatch(v, c) {
    if (c === "" || c == null) return true;
    if (typeof c === "number") return typeof v === "number" ? v === c : (typeof v === "string" && Number(v) === c && v !== "");
    var s = String(c), m = /^(>=|<=|<>|>|<|=)(.*)$/.exec(s), op = "=", rhs = s;
    if (m) { op = m[1]; rhs = m[2]; }
    var rn = rhs !== "" && !isNaN(Number(rhs)) ? Number(rhs) : null;
    if (rn !== null && (typeof v === "number" || (typeof v === "string" && v !== "" && !isNaN(Number(v))))) { var vn = Number(v); return op === "=" ? vn === rn : op === "<>" ? vn !== rn : op === ">" ? vn > rn : op === "<" ? vn < rn : op === ">=" ? vn >= rn : vn <= rn; }
    var vs = (v === "" || v == null ? "" : String(v)).toLowerCase(), cs = rhs.toLowerCase();
    if (op === "=" && !m) return vs.indexOf(cs) === 0 && cs !== "" ? true : vs === cs;
    if (op === "=") return rhs === "" ? vs === "" : vs === cs;
    if (op === "<>") return vs !== cs;
    return op === ">" ? vs > cs : op === "<" ? vs < cs : op === ">=" ? vs >= cs : vs <= cs;
  }
  function dbRows(a) {
    var db = tbl(a[0]), cr = tbl(a[2]); if (!db || !cr) return ERR("#VALUE!");
    var f = a[1], idx = -1;
    if (typeof f === "number") idx = Math.trunc(f) - 1; else { var fs = String(f).toLowerCase(); for (var i = 0; i < db[0].length; i++) if (String(db[0][i]).toLowerCase() === fs) { idx = i; break; } }
    if (idx < 0 || idx >= db[0].length) return ERR("#VALUE!");
    var hdr = db[0].map(function (h) { return String(h).toLowerCase(); }), out = [];
    for (var r = 1; r < db.length; r++) {
      var any = false;
      for (var k = 1; k < cr.length && !any; k++) {
        var ok = true, used = false;
        for (var c = 0; c < cr[0].length; c++) { var cv = cr[k][c]; if (cv === "" || cv == null) continue; used = true; var col = hdr.indexOf(String(cr[0][c]).toLowerCase()); if (col < 0 || !critMatch(db[r][col], cv)) { ok = false; break; } }
        if (ok) any = true; if (!used && cr.length > 1) any = true;
      }
      if (cr.length === 1) any = true;
      if (any) out.push(db[r][idx]);
    }
    return out;
  }
  function nums(vs) { return vs.filter(function (v) { return typeof v === "number"; }); }
  function ss(f) { var m = f.reduce(function (x, y) { return x + y; }, 0) / f.length, s = 0; f.forEach(function (v) { s += (v - m) * (v - m); }); return s; }
  function dfn(g) { return function (a) { var r = dbRows(a); if (isErr(r)) return r; return g(r); }; }
  D.DSUM = dfn(function (r) { return nums(r).reduce(function (x, y) { return x + y; }, 0); });
  D.DAVERAGE = dfn(function (r) { var n = nums(r); return n.length ? n.reduce(function (x, y) { return x + y; }, 0) / n.length : ERR("#DIV/0!"); });
  D.DCOUNT = dfn(function (r) { return nums(r).length; });
  D.DCOUNTA = dfn(function (r) { return r.filter(function (v) { return v !== "" && v != null; }).length; });
  D.DGET = dfn(function (r) { if (r.length === 0) return ERR("#VALUE!"); if (r.length > 1) return ERR("#NUM!"); return r[0]; });
  D.DMAX = dfn(function (r) { var n = nums(r); return n.length ? Math.max.apply(null, n) : 0; });
  D.DMIN = dfn(function (r) { var n = nums(r); return n.length ? Math.min.apply(null, n) : 0; });
  D.DPRODUCT = dfn(function (r) { var n = nums(r); return n.length ? n.reduce(function (x, y) { return x * y; }, 1) : 0; });
  D.DSTDEV = dfn(function (r) { var n = nums(r); return n.length > 1 ? Math.sqrt(ss(n) / (n.length - 1)) : ERR("#DIV/0!"); });
  D.DSTDEVP = dfn(function (r) { var n = nums(r); return n.length ? Math.sqrt(ss(n) / n.length) : ERR("#DIV/0!"); });
  D.DVAR = dfn(function (r) { var n = nums(r); return n.length > 1 ? ss(n) / (n.length - 1) : ERR("#DIV/0!"); });
  D.DVARP = dfn(function (r) { var n = nums(r); return n.length ? ss(n) / n.length : ERR("#DIV/0!"); });
  FX.ext(D);
})(typeof window !== "undefined" ? window : globalThis);
