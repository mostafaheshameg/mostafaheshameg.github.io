/* fx.js - محرك معادلات مصغّر شبيه بإكسل: مراجع، نطاقات، نصوص، مقارنات، دوال شائعة، أخطاء بنمط إكسل */
(function (root) {
  "use strict";

  var COLS = "ABCDEFGH";

  function colToNum(c) { return COLS.indexOf(c.toUpperCase()); }
  function numToCol(n) { return COLS[n]; }

  function cellsInRange(a, b) {
    var m1 = /^([A-Za-z])([0-9]+)$/.exec(a), m2 = /^([A-Za-z])([0-9]+)$/.exec(b);
    if (!m1 || !m2) return [];
    var c1 = colToNum(m1[1]), r1 = +m1[2], c2 = colToNum(m2[1]), r2 = +m2[2];
    var out = [];
    for (var c = Math.min(c1, c2); c <= Math.max(c1, c2); c++)
      for (var r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
        out.push(numToCol(c) + r);
    return out;
  }

  function ERR(name) { return { err: name }; }
  function isErr(v) { return v && typeof v === "object" && v.err; }

  /* ---------- tokenizer ---------- */
  function tokenize(src) {
    var toks = [], i = 0, s = src;
    while (i < s.length) {
      var ch = s[i];
      if (ch === " " || ch === "\t" || ch === "\n") { i++; continue; }
      if (ch === '"') {
        var j = i + 1, buf = "";
        while (j < s.length) {
          if (s[j] === '"') { if (s[j + 1] === '"') { buf += '"'; j += 2; continue; } break; }
          buf += s[j++];
        }
        if (j >= s.length) return null;
        toks.push({ t: "str", v: buf }); i = j + 1; continue;
      }
      if (/[0-9.]/.test(ch)) {
        var m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
        toks.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if (/[\$A-Za-zء-ي_]/.test(ch)) {
        var rest = s.slice(i);
        var rm = /^(\$?[A-Za-z]\$?[1-9][0-9]?)(:(\$?[A-Za-z]\$?[1-9][0-9]?))?/.exec(rest);
        if (rm && !/^[A-Za-zء-ي_][A-Za-zء-ي0-9_.]*\(/.test(rest)) {
          if (rm[3]) { toks.push({ t: "range", a: rm[1].replace(/\$/g, "").toUpperCase(), b: rm[3].replace(/\$/g, "").toUpperCase() }); i += rm[0].length; }
          else { toks.push({ t: "cell", v: rm[1].replace(/\$/g, "").toUpperCase() }); i += rm[1].length; }
          continue;
        }
        var wm = /^[A-Za-zء-ي_][A-Za-zء-ي0-9_.]*/.exec(rest);
        if (!wm) return null;
        var w = wm[0];
        toks.push({ t: "word", v: w.toUpperCase() }); i += w.length; continue;
      }
      var two = s.slice(i, i + 2);
      if (two === "<>" || two === "<=" || two === ">=") { toks.push({ t: "op", v: two }); i += 2; continue; }
      if ("+-*/^(),%&=<>{}" .indexOf(ch) >= 0 && ch !== "{" && ch !== "}") { toks.push({ t: "op", v: ch }); i++; continue; }
      return null;
    }
    return toks;
  }

  /* ---------- parser / evaluator ---------- */
  function Parser(toks, getCell, depth) {
    this.t = toks; this.i = 0; this.getCell = getCell; this.depth = depth || 0;
  }
  Parser.prototype.peek = function () { return this.t[this.i]; };
  Parser.prototype.next = function () { return this.t[this.i++]; };

  function cmp(op, l, r) {
    if (typeof l === "string" && typeof r === "string") { l = l.toLowerCase(); r = r.toLowerCase(); }
    switch (op) {
      case "=": return l === r;
      case "<>": return l !== r;
      case "<": return l < r;
      case ">": return l > r;
      case "<=": return l <= r;
      case ">=": return l >= r;
    }
    return false;
  }

  Parser.prototype.parseExpr = function () {
    var v = this.parseConcat();
    if (this.peek() && this.peek().t === "op" && ["=", "<>", "<", ">", "<=", ">="].indexOf(this.peek().v) >= 0) {
      var op = this.next().v, r = this.parseConcat();
      if (isErr(v)) return v; if (isErr(r)) return r;
      if (v && v.map && !(r && r.map)) {
        var bl = { boolList: [], map: v.map };
        Object.keys(v.map).forEach(function (k) {
          var x = v.map[k];
          if (x == null || x === "") x = typeof r === "number" ? 0 : "";
          bl.boolList.push(cmp(op, x, r));
        });
        return bl;
      }
      if (r && r.map && !(v && v.map)) {
        var bl2 = { boolList: [], map: r.map };
        Object.keys(r.map).forEach(function (k) {
          var y = r.map[k];
          if (y == null || y === "") y = typeof v === "number" ? 0 : "";
          bl2.boolList.push(cmp(op, v, y));
        });
        return bl2;
      }
      if (v == null || v === "") v = typeof r === "number" ? 0 : "";
      if (r == null || r === "") r = typeof v === "number" ? 0 : "";
      return cmp(op, v, r);
    }
    return v;
  };
  Parser.prototype.parseConcat = function () {
    var v = this.parseTerm2();
    while (this.peek() && this.peek().t === "op" && this.peek().v === "&") {
      this.next(); var r = this.parseTerm2();
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = toText(v) + toText(r);
    }
    return v;
  };
  function toText(v) {
    if (v && typeof v === "object") return "#VALUE!";
    if (v === true) return "TRUE";
    if (v === false) return "FALSE";
    if (v == null || v === "") return "";
    if (typeof v === "number") { var r = Math.round(v * 1e10) / 1e10; return String(r); }
    return String(v);
  }
  Parser.prototype.parseTerm2 = function () {
    var v = this.parseTerm();
    while (this.peek() && this.peek().t === "op" && (this.peek().v === "+" || this.peek().v === "-")) {
      var op = this.next().v, r = this.parseTerm();
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = num(v) ; r = num(r);
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  function num(v) {
    if (typeof v === "number") return v;
    if (v === true) return 1;
    if (v === false || v === "" || v == null) return 0;
    var n = Number(v);
    return isNaN(n) ? ERR("#VALUE!") : n;
  }
  Parser.prototype.parseTerm = function () {
    var v = this.parseFactor();
    while (this.peek() && this.peek().t === "op" && (this.peek().v === "*" || this.peek().v === "/")) {
      var op = this.next().v, r = this.parseFactor();
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = num(v); r = num(r);
      if (isErr(v)) return v; if (isErr(r)) return r;
      if (op === "/" && r === 0) return ERR("#DIV/0!");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  Parser.prototype.parseFactor = function () {
    var v = this.parseAtom();
    while (this.peek() && this.peek().t === "op" && this.peek().v === "^") {
      this.next(); var r = this.parseAtom();
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = num(v); r = num(r);
      if (isErr(v)) return v; if (isErr(r)) return r;
      v = Math.pow(v, r);
    }
    while (this.peek() && this.peek().t === "op" && this.peek().v === "%") {
      this.next();
      if (isErr(v)) return v;
      v = num(v); if (isErr(v)) return v;
      v = v / 100;
    }
    return v;
  };
  Parser.prototype.parseAtom = function () {
    var tk = this.next();
    if (!tk) return ERR("#VALUE!");
    if (tk.t === "num") return tk.v;
    if (tk.t === "str") return tk.v;
    if (tk.t === "word" && (tk.v === "TRUE" || tk.v === "صح")) {
      if (!(this.peek() && this.peek().v === "(")) return true;
    }
    if (tk.t === "word" && (tk.v === "FALSE" || tk.v === "غلط")) {
      if (!(this.peek() && this.peek().v === "(")) return false;
    }
    if (tk.t === "cell") {
      this.lastRef = tk.v;
      var cv = this.getCell(tk.v, this.depth);
      if (isErr(cv)) return cv;
      return cv;
    }
    if (tk.t === "range") {
      var rvals = [], rcells = cellsInRange(tk.a, tk.b), rmap = {}, rself = this;
      rcells.forEach(function (a2) {
        var rv = rself.getCell(a2, rself.depth);
        if (isErr(rv)) rv = "";
        rmap[a2] = rv;
        if (typeof rv === "number") rvals.push(rv);
      });
      return { list: rvals, map: rmap, a: tk.a, b: tk.b };
    }
    if (tk.t === "op" && tk.v === "-") {
      var n = this.parseAtom();
      if (isErr(n)) return n;
      n = num(n); return isErr(n) ? n : -n;
    }
    if (tk.t === "op" && tk.v === "(") {
      var inner = this.parseExpr();
      if (!this.peek() || this.peek().v !== ")") return ERR("#VALUE!");
      this.next();
      return inner;
    }
    if (tk.t === "word") {
      if (!this.peek() || this.peek().v !== "(") return ERR("#NAME?");
      this.next();
      var args = [], base = null;
      if (this.peek() && this.peek().v !== ")") {
        for (;;) {
          args.push(this.parseArg());
          if (args.length === 1) base = (args[0] && args[0].a) ? args[0].a : this.lastRef;
          if (this.peek() && this.peek().v === ",") { this.next(); continue; }
          break;
        }
      }
      if (!this.peek() || this.peek().v !== ")") return ERR("#VALUE!");
      this.next();
      return callFunc(tk.v, args, this, base);
    }
    return ERR("#VALUE!");
  };
  Parser.prototype.parseArg = function () {
    var nt = this.t[this.i + 1];
    if (this.peek() && this.peek().t === "range" && nt && nt.t === "op" && (nt.v === "," || nt.v === ")")) {
      var rg = this.next();
      var vals = [], cells = cellsInRange(rg.a, rg.b), self = this;
      var map = {};
      cells.forEach(function (a) {
        var v = self.getCell(a, self.depth);
        if (isErr(v)) v = "";
        map[a] = v;
        if (typeof v === "number") vals.push(v);
      });
      return { list: vals, map: map, a: rg.a, b: rg.b };
    }
    return this.parseExpr();
  };

  function flat(args) {
    var out = [];
    args.forEach(function (a) {
      if (a && a.list) out = out.concat(a.list);
      else if (typeof a === "number") out.push(a);
    });
    return out;
  }
  function truthy(v) {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "string") return v !== "" && v.toUpperCase() !== "FALSE";
    return !!v;
  }
  // criteria matcher: number, text, or ">5" / "<=10" / "<>x" style
  function critFn(c) {
    if (c && c.list) return null;
    if (typeof c === "number") return function (v) { return v === c; };
    var s = toText(c);
    var m = /^(<=|>=|<>|=|<|>)(.*)$/.exec(s);
    if (m) {
      var op = m[1], rhs = m[2], rn = Number(rhs);
      return function (v) {
        var x = (typeof v === "number" && !isNaN(rn) && rhs !== "") ? v : toText(v);
        var y = (typeof x === "number") ? rn : rhs;
        return cmp(op, x, y);
      };
    }
    if (s.indexOf("*") >= 0 || s.indexOf("?") >= 0) {
      var re = new RegExp("^" + s.split("").map(function (ch) {
        if (ch === "*") return ".*";
        if (ch === "?") return ".";
        return ch.replace(/[.*+^${}()|[\]\\]/g, "\\$&");
      }).join("") + "$", "i");
      return function (v) { return re.test(toText(v)); };
    }
    var low = s.toLowerCase(), asNum = Number(s);
    return function (v) {
      if (typeof v === "number" && s !== "" && !isNaN(asNum)) return v === asNum;
      return toText(v).toLowerCase() === low;
    };
  }
  function rangeRows(arg) {
    // matrix rows for A1:B5 style args, in row order
    var m1 = /^([A-Z])([0-9]+)$/.exec(arg.a), m2 = /^([A-Z])([0-9]+)$/.exec(arg.b);
    var c1 = colToNum(m1[1]), r1 = +m1[2], c2 = colToNum(m2[1]), r2 = +m2[2];
    var rows = [];
    for (var r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      var row = [];
      for (var c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) row.push(arg.map[numToCol(c) + r]);
      rows.push(row);
    }
    return rows;
  }

  var FUNCS = {
    SUM: function (a) { return flat(a).reduce(function (x, y) { return x + y; }, 0); },
    AVERAGE: function (a) { var f = flat(a); return f.length ? f.reduce(function (x, y) { return x + y; }, 0) / f.length : ERR("#DIV/0!"); },
    MAX: function (a) { var f = flat(a); return f.length ? Math.max.apply(null, f) : 0; },
    MIN: function (a) { var f = flat(a); return f.length ? Math.min.apply(null, f) : 0; },
    COUNT: function (a) { return flat(a).length; },
    COUNTA: function (a) {
      var n = 0;
      a.forEach(function (x) {
        if (x && x.map) Object.keys(x.map).forEach(function (k) { if (x.map[k] !== "") n++; });
        else if (x !== "" && x != null && !x.list) n++;
        else if (x && x.list) n += x.list.length;
      });
      return n;
    },
    ABS: function (a) { var v = num(a[0]); return isErr(v) ? v : Math.abs(v); },
    ROUND: function (a) {
      var v = num(a[0]); if (isErr(v)) return v;
      var d = typeof a[1] === "number" ? a[1] : 0, p = Math.pow(10, d);
      var av = Math.abs(v), sg = v < 0 ? -1 : 1;
      var sc = Number(av + "e" + d);
      var r = isNaN(sc) ? Math.round(av * p) : Math.round(sc);
      var out = Number(r + "e" + (-d));
      return sg * (isNaN(out) ? r / p : out);
    },
    ROUNDUP: function (a) { var v = num(a[0]); if (isErr(v)) return v; var d = typeof a[1] === "number" ? a[1] : 0, p = Math.pow(10, d); return Math.ceil(Math.abs(v) * p) / p * (v < 0 ? -1 : 1); },
    ROUNDDOWN: function (a) { var v = num(a[0]); if (isErr(v)) return v; var d = typeof a[1] === "number" ? a[1] : 0, p = Math.pow(10, d); return Math.floor(Math.abs(v) * p) / p * (v < 0 ? -1 : 1); },
    INT: function (a) { var v = num(a[0]); return isErr(v) ? v : Math.floor(v); },
    MOD: function (a) { var x = num(a[0]), y = num(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; if (y === 0) return ERR("#DIV/0!"); return ((x % y) + y) % y; },
    POWER: function (a) { var x = num(a[0]), y = num(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; return Math.pow(x, y); },
    SQRT: function (a) { var v = num(a[0]); if (isErr(v)) return v; return v < 0 ? ERR("#NUM!") : Math.sqrt(v); },
    IF: function (a) {
      var c = a[0]; if (isErr(c)) return c;
      if (truthy(c)) return a.length > 1 ? a[1] : true;
      return a.length > 2 ? a[2] : false;
    },
    AND: function (a) { for (var i = 0; i < a.length; i++) { if (isErr(a[i])) return a[i]; if (!truthy(a[i])) return false; } return true; },
    OR: function (a) { for (var i = 0; i < a.length; i++) { if (isErr(a[i])) return a[i]; if (truthy(a[i])) return true; } return false; },
    NOT: function (a) { return !truthy(a[0]); },
    IFERROR: function (a) { return isErr(a[0]) ? (a.length > 1 ? a[1] : "") : a[0]; },
    IFNA: function (a) { return (isErr(a[0]) && a[0].err === "#N/A") ? (a.length > 1 ? a[1] : "") : a[0]; },
    COUNTIF: function (a) {
      if (!a[0] || !a[0].map) return ERR("#VALUE!");
      var f = critFn(a[1]); if (!f) return ERR("#VALUE!");
      var n = 0; Object.keys(a[0].map).forEach(function (k) { if (a[0].map[k] !== "" && f(a[0].map[k])) n++; });
      return n;
    },
    SUMIF: function (a) {
      if (!a[0] || !a[0].map) return ERR("#VALUE!");
      var f = critFn(a[1]); if (!f) return ERR("#VALUE!");
      var sumMap = (a[2] && a[2].map) ? a[2].map : a[0].map;
      var keys = Object.keys(a[0].map), skeys = Object.keys(sumMap);
      var total = 0;
      keys.forEach(function (k, idx) {
        if (a[0].map[k] !== "" && f(a[0].map[k])) {
          var sv = sumMap[skeys[idx]];
          if (typeof sv === "number") total += sv;
        }
      });
      return total;
    },
    VLOOKUP: function (a) {
      if (!a[1] || !a[1].map) return ERR("#VALUE!");
      var key = a[0], rows = rangeRows(a[1]);
      var idx = num(a[2]); if (isErr(idx)) return idx;
      if (idx < 1 || idx > rows[0].length) return ERR("#REF!");
      var approx = a.length < 4 || truthy(a[3]);
      for (var i = 0; i < rows.length; i++) {
        var v = rows[i][0];
        var match = approx ? (typeof v === "number" && typeof key === "number" ? v <= key : toText(v).toLowerCase() <= toText(key).toLowerCase())
          : (typeof v === "number" && typeof key === "number" ? v === key : toText(v).toLowerCase() === toText(key).toLowerCase());
        if (approx) {
          if (i === rows.length - 1 || !match) {
            if (match) return rows[i][idx - 1];
            if (i > 0) return rows[i - 1][idx - 1];
            return ERR("#N/A");
          }
        } else if (match) return rows[i][idx - 1];
      }
      return ERR("#N/A");
    },
    INDEX: function (a) {
      if (!a[0] || !a[0].map) return ERR("#VALUE!");
      var rows = rangeRows(a[0]);
      var r = num(a[1]); if (isErr(r)) return r;
      var c = a.length > 2 ? num(a[2]) : 1; if (isErr(c)) return c;
      if (r < 1 || c < 1 || r > rows.length || c > rows[0].length) return ERR("#REF!");
      return rows[r - 1][c - 1];
    },
    MATCH: function (a) {
      if (!a[1] || !a[1].map) return ERR("#N/A");
      var key = a[0], rows = rangeRows(a[1]);
      var vals = rows.length === 1 ? rows[0] : rows.map(function (r) { return r[0]; });
      var mt = a.length > 2 ? num(a[2]) : 0;
      if ((mt === 1 || mt === -1) && typeof key === "number") {
        var bi = -1, bv = null;
        for (var j = 0; j < vals.length; j++) { var w = vals[j]; if (typeof w !== "number") continue; if (mt === 1 ? w <= key : w >= key) { if (bv === null || (mt === 1 ? w >= bv : w <= bv)) { bv = w; bi = j; } } }
        return bi < 0 ? ERR("#N/A") : bi + 1;
      }
      for (var i = 0; i < vals.length; i++) {
        var v = vals[i];
        if (typeof v === "number" && typeof key === "number" ? v === key : toText(v).toLowerCase() === toText(key).toLowerCase()) return i + 1;
      }
      return ERR("#N/A");
    },
    LEN: function (a) { return toText(a[0]).length; },
    LEFT: function (a) { var n = a.length > 1 ? num(a[1]) : 1; return toText(a[0]).slice(0, n); },
    RIGHT: function (a) { var n = a.length > 1 ? num(a[1]) : 1; var s = toText(a[0]); return s.slice(Math.max(0, s.length - n)); },
    MID: function (a) { var st = num(a[1]), n = num(a[2]); if (isErr(st) || isErr(n)) return ERR("#VALUE!"); return toText(a[0]).substr(st - 1, n); },
    UPPER: function (a) { return toText(a[0]).toUpperCase(); },
    LOWER: function (a) { return toText(a[0]).toLowerCase(); },
    TRIM: function (a) { return toText(a[0]).trim().replace(/  +/g, " "); },
    CONCAT: function (a) { return a.map(function (x) { return x && x.list !== undefined ? "" : toText(x); }).join(""); },
    CONCATENATE: function (a) { return a.map(function (x) { return x && x.list !== undefined ? "" : toText(x); }).join(""); },
    TEXTJOIN: function (a) {
      var d = toText(a[0]), parts = [];
      a.slice(2).forEach(function (x) {
        if (x && x.map) Object.keys(x.map).forEach(function (k) { if (x.map[k] !== "") parts.push(toText(x.map[k])); });
        else if (x !== "" && x != null) parts.push(toText(x));
      });
      return parts.join(d);
    }
  };
  /* ---------- pro pack: ifs-family, lookup, text, dates, stats ---------- */
  function rangeCells(arg) {
    if (!arg || !arg.map) return null;
    return cellsInRange(arg.a, arg.b).map(function (a) { return arg.map[a]; });
  }
  function ifsAgg(a, mode) {
    // mode: "sum" | "count" | "avg". SUMIFS/AVERAGEIFS: a[0]=target range, then pairs. COUNTIFS: pairs only.
    var target = null, pairs = a;
    if (mode !== "count") { target = rangeCells(a[0]); pairs = a.slice(1); if (!target) return ERR("#VALUE!"); }
    if (pairs.length % 2 !== 0 || pairs.length < 2) return ERR("#VALUE!");
    var sets = [];
    for (var i = 0; i < pairs.length; i += 2) {
      var vals = rangeCells(pairs[i]); if (!vals) return ERR("#VALUE!");
      var f = critFn(pairs[i + 1]); if (!f) return ERR("#VALUE!");
      sets.push({ vals: vals, f: f });
    }
    var n = sets[0].vals.length, total = 0, cnt = 0;
    for (var r = 0; r < n; r++) {
      var ok = true, emptySeen = false;
      for (var s = 0; s < sets.length; s++) {
        var v = sets[s].vals[r];
        if (v === "" || v == null) { emptySeen = true; break; }
        if (!sets[s].f(v)) { ok = false; break; }
      }
      if (emptySeen || !ok) continue;
      if (mode === "count") { cnt++; continue; }
      var tv = target[r];
      if (typeof tv === "number") { total += tv; cnt++; }
    }
    if (mode === "count") return cnt;
    if (mode === "avg") return cnt ? total / cnt : ERR("#DIV/0!");
    return total;
  }
  var DAY_MS = 86400000, SERIAL0 = 25569; // serial of 1970-01-01
  function ymdToSerial(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY_MS) + SERIAL0; }
  function serialToYMD(s) { var t = new Date(Math.round((s - SERIAL0) * DAY_MS)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function serialArg(v) { var n = num(v); return isErr(n) ? n : Math.floor(n); }

  FUNCS.SUMIFS = function (a) { return ifsAgg(a, "sum"); };
  FUNCS.COUNTIFS = function (a) { return ifsAgg(a, "count"); };
  FUNCS.AVERAGEIFS = function (a) { return ifsAgg(a, "avg"); };
  FUNCS.XLOOKUP = function (a) {
    var lk = rangeCells(a[1]), rt = rangeCells(a[2]);
    if (!lk || !rt) return ERR("#VALUE!");
    var key = a[0];
    for (var i = 0; i < lk.length; i++) {
      var v = lk[i];
      if (typeof v === "number" && typeof key === "number" ? v === key : toText(v).toLowerCase() === toText(key).toLowerCase()) return rt[i];
    }
    return a.length > 3 ? a[3] : ERR("#N/A");
  };
  FUNCS.HLOOKUP = function (a) {
    if (!a[1] || !a[1].map) return ERR("#VALUE!");
    var key = a[0], rows = rangeRows(a[1]);
    var idx = num(a[2]); if (isErr(idx)) return idx;
    if (idx < 1 || idx > rows.length) return ERR("#REF!");
    var approx = a.length < 4 || truthy(a[3]);
    var header = rows[0], c;
    if (!approx) {
      for (c = 0; c < header.length; c++) {
        var v = header[c];
        if (typeof v === "number" && typeof key === "number" ? v === key : toText(v).toLowerCase() === toText(key).toLowerCase()) return rows[idx - 1][c];
      }
      return ERR("#N/A");
    }
    var best = -1;
    for (c = 0; c < header.length; c++) {
      var hv = header[c];
      var okm = typeof hv === "number" && typeof key === "number" ? hv <= key : toText(hv).toLowerCase() <= toText(key).toLowerCase();
      if (okm) best = c; else break;
    }
    return best < 0 ? ERR("#N/A") : rows[idx - 1][best];
  };
  FUNCS.IFS = function (a) { for (var i = 0; i + 1 < a.length; i += 2) { if (truthy(a[i])) return a[i + 1]; } return ERR("#N/A"); };
  FUNCS.SWITCH = function (a) {
    var e = a[0];
    for (var i = 1; i + 1 < a.length; i += 2) { if (cmp("=", e, a[i])) return a[i + 1]; }
    return a.length % 2 === 0 ? a[a.length - 1] : ERR("#N/A");
  };
  FUNCS.XOR = function (a) { var n = 0; a.forEach(function (x) { if (truthy(x)) n++; }); return n % 2 === 1; };
  FUNCS.SUBSTITUTE = function (a) {
    var s = toText(a[0]), old = toText(a[1]), nw = toText(a[2]);
    if (old === "") return s;
    if (a.length > 3) {
      var want = num(a[3]), seen = 0, out = "", pos = 0;
      for (;;) {
        var p = s.indexOf(old, pos);
        if (p < 0) { out += s.slice(pos); break; }
        seen++;
        out += s.slice(pos, p) + (seen === want ? nw : old);
        pos = p + old.length;
      }
      return out;
    }
    return s.split(old).join(nw);
  };
  FUNCS.REPLACE = function (a) {
    var s = toText(a[0]), st = num(a[1]), n = num(a[2]), nw = toText(a[3]);
    if (isErr(st) || isErr(n)) return ERR("#VALUE!");
    return s.slice(0, st - 1) + nw + s.slice(st - 1 + n);
  };
  FUNCS.FIND = function (a) {
    var sub = toText(a[0]), s = toText(a[1]), st = a.length > 2 ? num(a[2]) : 1;
    var p = s.indexOf(sub, st - 1);
    return p < 0 ? ERR("#VALUE!") : p + 1;
  };
  FUNCS.SEARCH = function (a) {
    var sub = toText(a[0]).toLowerCase(), s = toText(a[1]).toLowerCase(), st = a.length > 2 ? num(a[2]) : 1;
    var p = s.indexOf(sub, st - 1);
    return p < 0 ? ERR("#VALUE!") : p + 1;
  };
  FUNCS.TEXT = function (a) {
    var v = num(a[0]); if (isErr(v)) return v;
    var f = toText(a[1]);
    if (/[ymdhs]/i.test(f) && !/[0#]/.test(f)) {
      var ymd = serialToYMD(Math.floor(v)), fr = v - Math.floor(v), secs = Math.round(fr * 86400), H = Math.floor(secs / 3600) % 24, Mi = Math.floor(secs / 60) % 60, S = secs % 60;
      var dow = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).getUTCDay();
      var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      function p2(x) { return (x < 10 ? "0" : "") + x; }
      var low = f.toLowerCase(), out = "", i = 0, lastH = false;
      while (i < low.length) {
        var rest = low.slice(i), mt;
        if ((mt = /^y{3,4}/.exec(rest))) { out += ymd.y; i += mt[0].length; }
        else if ((mt = /^y{1,2}/.exec(rest))) { out += p2(ymd.y % 100); i += mt[0].length; }
        else if ((mt = /^m{1,5}/.exec(rest))) {
          var L = mt[0].length, nextS = /^m+[^a-z]*s/.test(rest);
          if (lastH || nextS) out += L >= 2 ? p2(Mi) : Mi;
          else out += L === 1 ? ymd.m : L === 2 ? p2(ymd.m) : L === 3 ? MN[ymd.m - 1].slice(0, 3) : MN[ymd.m - 1];
          i += L; lastH = false;
        }
        else if ((mt = /^d{1,4}/.exec(rest))) { var D = mt[0].length; out += D === 1 ? ymd.d : D === 2 ? p2(ymd.d) : D === 3 ? DN[dow].slice(0, 3) : DN[dow]; i += D; }
        else if ((mt = /^h{1,2}/.exec(rest))) { out += mt[0].length === 2 ? p2(H) : H; i += mt[0].length; lastH = true; }
        else if ((mt = /^s{1,2}/.exec(rest))) { out += mt[0].length === 2 ? p2(S) : S; i += mt[0].length; }
        else { out += f[i]; if (f[i] !== ":" && f[i] !== " ") lastH = false; i++; }
      }
      return out;
    }
    if (/^0+$/.test(f)) { var rv = Math.round(v); return String(Math.abs(rv)).padStart(f.length, "0").replace(/^/, rv < 0 ? "-" : ""); }
    if (/^0+\.0+$/.test(f)) { var pp = f.split("."); var sv = Math.abs(v).toFixed(pp[1].length).split("."); return (v < 0 ? "-" : "") + sv[0].padStart(pp[0].length, "0") + "." + sv[1]; }
    var pct = f.indexOf("%") >= 0;
    var dec = (f.split(".")[1] || "").replace(/[^0#].*$/, "").length;
    var grp = f.indexOf(",") >= 0;
    var x = pct ? v * 100 : v;
    var s = x.toFixed(dec);
    if (grp) { var p = s.split("."); var neg = p[0][0] === "-" ? "-" : ""; var digs = neg ? p[0].slice(1) : p[0]; p[0] = neg + digs.replace(/\B(?=(\d{3})+(?!\d))/g, ","); s = p.join("."); }
    return pct ? s + "%" : s;
  };
  FUNCS.DATE = function (a) {
    var y = num(a[0]), m = num(a[1]), d = num(a[2]);
    if (isErr(y) || isErr(m) || isErr(d)) return ERR("#VALUE!");
    if (y < 100) y += 1900;
    return ymdToSerial(y, m, d);
  };
  FUNCS.DATEVALUE = function (a) {
    var m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(toText(a[0]).trim());
    return m ? ymdToSerial(+m[1], +m[2], +m[3]) : ERR("#VALUE!");
  };
  FUNCS.YEAR = function (a) { var s = serialArg(a[0]); return isErr(s) ? s : serialToYMD(s).y; };
  FUNCS.MONTH = function (a) { var s = serialArg(a[0]); return isErr(s) ? s : serialToYMD(s).m; };
  FUNCS.DAY = function (a) { var s = serialArg(a[0]); return isErr(s) ? s : serialToYMD(s).d; };
  FUNCS.DAYS = function (a) { var e = serialArg(a[0]), s = serialArg(a[1]); if (isErr(e) || isErr(s)) return ERR("#VALUE!"); return e - s; };
  FUNCS.DATEDIF = function (a) {
    var s = serialArg(a[0]), e = serialArg(a[1]), u = toText(a[2]).toUpperCase();
    if (isErr(s) || isErr(e)) return ERR("#VALUE!");
    if (e < s) return ERR("#NUM!");
    if (u === "D") return e - s;
    var A = serialToYMD(s), B = serialToYMD(e);
    var months = (B.y - A.y) * 12 + (B.m - A.m) - (B.d < A.d ? 1 : 0);
    if (u === "M") return months;
    if (u === "Y") return Math.floor(months / 12);
    return ERR("#VALUE!");
  };
  FUNCS.EDATE = function (a) {
    var s = serialArg(a[0]), k = num(a[1]);
    if (isErr(s) || isErr(k)) return ERR("#VALUE!");
    var A = serialToYMD(s);
    var dt = Date.UTC(A.y, A.m - 1 + k, A.d);
    var t = new Date(dt);
    if (t.getUTCDate() !== A.d) dt = Date.UTC(A.y, A.m - 1 + k + 1, 0);
    return Math.round(dt / DAY_MS) + SERIAL0;
  };
  FUNCS.EOMONTH = function (a) {
    var s = serialArg(a[0]), k = num(a[1]);
    if (isErr(s) || isErr(k)) return ERR("#VALUE!");
    var A = serialToYMD(s);
    return Math.round(Date.UTC(A.y, A.m - 1 + k + 1, 0) / DAY_MS) + SERIAL0;
  };
  FUNCS.WEEKDAY = function (a) {
    var s = serialArg(a[0]); if (isErr(s)) return s;
    var dow = new Date((s - SERIAL0) * DAY_MS).getUTCDay(); // 0=Sun
    var t = a.length > 1 ? num(a[1]) : 1;
    return t === 2 ? ((dow + 6) % 7) + 1 : dow + 1;
  };
  FUNCS.WORKDAY = function (a) {
    var s = serialArg(a[0]), k = num(a[1]);
    if (isErr(s) || isErr(k)) return ERR("#VALUE!");
    var step = k >= 0 ? 1 : -1, left = Math.abs(k), cur = s;
    while (left > 0) {
      cur += step;
      var dow = new Date((cur - SERIAL0) * DAY_MS).getUTCDay();
      if (dow !== 0 && dow !== 6) left--;
    }
    return cur;
  };
  FUNCS.MEDIAN = function (a) {
    var f = flat(a).slice().sort(function (x, y) { return x - y; });
    if (!f.length) return ERR("#DIV/0!");
    var m = f.length >> 1;
    return f.length % 2 ? f[m] : (f[m - 1] + f[m]) / 2;
  };
  FUNCS.LARGE = function (a) { var f = flat([a[0]]).slice().sort(function (x, y) { return y - x; }); var k = num(a[1]); return (k >= 1 && k <= f.length) ? f[k - 1] : ERR("#NUM!"); };
  FUNCS.SMALL = function (a) { var f = flat([a[0]]).slice().sort(function (x, y) { return x - y; }); var k = num(a[1]); return (k >= 1 && k <= f.length) ? f[k - 1] : ERR("#NUM!"); };
  FUNCS.RANK = function (a) {
    var v = num(a[0]); if (isErr(v)) return v;
    var f = flat([a[1]]), asc = a.length > 2 && num(a[2]) !== 0, n = 1;
    f.forEach(function (x) { if (asc ? x < v : x > v) n++; });
    return n;
  };
  FUNCS.SUMPRODUCT = function (a) {
    var sets = a.map(rangeCells);
    if (sets.some(function (s) { return !s; })) return ERR("#VALUE!");
    var n = sets[0].length, total = 0;
    for (var i = 0; i < n; i++) {
      var p = 1;
      for (var s = 0; s < sets.length; s++) { var v = sets[s][i]; p *= (typeof v === "number") ? v : 0; }
      total += p;
    }
    return total;
  };
  FUNCS.STDEV = function (a) {
    var f = flat(a); if (f.length < 2) return ERR("#DIV/0!");
    var m = f.reduce(function (x, y) { return x + y; }, 0) / f.length;
    return Math.sqrt(f.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / (f.length - 1));
  };
  FUNCS.CEILING = function (a) { var v = num(a[0]), s = a.length > 1 ? num(a[1]) : 1; if (isErr(v) || isErr(s) || s === 0) return ERR("#VALUE!"); return Math.ceil(v / s) * s; };
  FUNCS.FLOOR = function (a) { var v = num(a[0]), s = a.length > 1 ? num(a[1]) : 1; if (isErr(v) || isErr(s) || s === 0) return ERR("#VALUE!"); return Math.floor(v / s) * s; };
  FUNCS.MROUND = function (a) { var v = num(a[0]), s = num(a[1]); if (isErr(v) || isErr(s) || s === 0) return ERR("#VALUE!"); return Math.round(v / s) * s; };
  FUNCS.ISNUMBER = function (a) { return typeof a[0] === "number"; };
  FUNCS.ISTEXT = function (a) { return typeof a[0] === "string" && a[0] !== ""; };
  FUNCS.ISBLANK = function (a) { return a[0] === "" || a[0] == null; };
  FUNCS.ISERROR = function (a) { return !!isErr(a[0]); };

  FUNCS.TODAY = function () { return Math.floor(Date.now() / 86400000) + 25569; };
  FUNCS.NOW = function () { return Date.now() / 86400000 + 25569; };
  FUNCS.REPT = function (a) { var t = toText(a[0]), n = num(a[1]); if (isErr(n)) return n; if (n < 0) return ERR("#VALUE!"); n = Math.floor(n); return t.repeat(n); };
  FUNCS.EXACT = function (a) { return toText(a[0]) === toText(a[1]); };
  FUNCS.VAR = function (a) { var f = flat(a); if (f.length < 2) return ERR("#DIV/0!"); var m = f.reduce(function (x, y) { return x + y; }, 0) / f.length; return f.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / (f.length - 1); };
  FUNCS.PERCENTILE = function (a) { var f = flat([a[0]]).slice().sort(function (x, y) { return x - y; }); var k = num(a[1]); if (isErr(k)) return k; if (k < 0 || k > 1) return ERR("#NUM!"); if (!f.length) return ERR("#NUM!"); var r = k * (f.length - 1), lo = Math.floor(r), hi = Math.ceil(r); return f[lo] + (f[hi] - f[lo]) * (r - lo); };
  FUNCS.MODE = function (a) { var f = flat(a), freq = {}, best = null, bn = 0; for (var i = 0; i < f.length; i++) { var k2 = f[i]; freq[k2] = (freq[k2] || 0) + 1; if (freq[k2] > bn) { bn = freq[k2]; best = f[i]; } } return bn > 1 ? best : ERR("#N/A"); };

  /* كل القيم بما فيها النصوص والأخطاء (مش الأرقام بس) */
  function allVals(args) {
    var out = [];
    args.forEach(function (x) {
      if (x && x.map) { Object.keys(x.map).forEach(function (k) { var v = x.map[k]; if (v !== "") out.push(v); }); }
      else if (x && x.list) { x.list.forEach(function (v) { out.push(v); }); }
      else if (x !== "" && x != null) out.push(x);
    });
    return out;
  }
  /* عمليات SUBTOTAL/AGGREGATE: 1=متوسط 2=عد أرقام 3=عد غير فاضي 4=أكبر 5=أصغر 6=ضرب 7=STDEV.S 8=STDEV.P 9=جمع 10=VAR.S 11=VAR.P */
  function subAggNum(fn, vals) {
    var nums = vals.filter(function (v) { return typeof v === "number"; });
    var n = nums.length, sum = 0, i;
    for (i = 0; i < n; i++) sum += nums[i];
    function variance(sample) {
      var need = sample ? 2 : 1; if (n < need) return ERR("#DIV/0!");
      var m = n ? sum / n : 0, s = 0;
      for (var i2 = 0; i2 < n; i2++) s += (nums[i2] - m) * (nums[i2] - m);
      return s / (sample ? n - 1 : n);
    }
    switch (fn) {
      case 1: return n ? sum / n : ERR("#DIV/0!");
      case 2: return n;
      case 3: return vals.length;
      case 4: return n ? Math.max.apply(null, nums) : 0;
      case 5: return n ? Math.min.apply(null, nums) : 0;
      case 6: var p = 1; for (i = 0; i < n; i++) p *= nums[i]; return p;
      case 7: return variance(true);
      case 8: return variance(false);
      case 9: return sum;
      case 10: return variance(true);
      case 11: return variance(false);
    }
    return ERR("#VALUE!");
  }
  FUNCS.QUOTIENT = function (a) { var x = num(a[0]), y = num(a[1]); if (isErr(x)) return x; if (isErr(y)) return y; if (y === 0) return ERR("#DIV/0!"); return Math.trunc(x / y); };
  FUNCS.SUBTOTAL = function (a) {
    var fn = num(a[0]); if (isErr(fn)) return fn;
    if (fn > 100) fn -= 100;
    var vals = allVals(a.slice(1));
    for (var i = 0; i < vals.length; i++) { if (isErr(vals[i])) return vals[i]; }
    return subAggNum(fn, vals);
  };
  FUNCS.AGGREGATE = function (a) {
    var fn = num(a[0]), opt = num(a[1]);
    if (isErr(fn)) return fn; if (isErr(opt)) return opt;
    var ignore = opt === 2 || opt === 3 || opt === 6 || opt === 7;
    var vals = allVals(a.slice(2)).filter(function (v) { return !(ignore && isErr(v)); });
    for (var i = 0; i < vals.length; i++) { if (isErr(vals[i])) return vals[i]; }
    return subAggNum(fn, vals);
  };
  FUNCS.TEXTJOIN = function (a) {
    var d = toText(a[0]), ign = truthy(a[1]), parts = [];
    for (var i = 2; i < a.length; i++) {
      var x = a[i];
      if (x && x.map) { Object.keys(x.map).forEach(function (k) { var v = x.map[k]; if ((v === "" || v == null) && ign) return; parts.push(toText(v)); }); }
      else if (x && x.list) { x.list.forEach(function (v) { parts.push(toText(v)); }); }
      else { if ((x === "" || x == null) && ign) continue; parts.push(toText(x)); }
    }
    return parts.join(d);
  };
  FUNCS.CONCAT = function (a) {
    var s2 = "";
    a.forEach(function (x) {
      if (x && x.map) { Object.keys(x.map).forEach(function (k) { s2 += toText(x.map[k]); }); }
      else if (x && x.list) { x.list.forEach(function (v) { s2 += toText(v); }); }
      else s2 += toText(x);
    });
    return s2;
  };
  FUNCS.FILTER = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), inc = a[1];
    if (inc && inc.boolList) {
      if (inc.boolList.length !== rows.length) return ERR("#VALUE!");
      var out = rows.filter(function (r, i) { return inc.boolList[i]; });
      if (!out.length) return a.length > 2 ? { spill: [[a[2]]] } : ERR("#CALC!");
      return { spill: out };
    }
    if (inc && inc.map) {
      var keys = Object.keys(inc.map);
      if (keys.length !== rows.length) return ERR("#VALUE!");
      var out2 = rows.filter(function (r, i) { return truthy(inc.map[keys[i]]); });
      if (!out2.length) return a.length > 2 ? { spill: [[a[2]]] } : ERR("#CALC!");
      return { spill: out2 };
    }
    return ERR("#VALUE!");
  };
  FUNCS.SORT = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]);
    var ci = 0, ord = 1;
    if (a.length > 1) { ci = num(a[1]); if (isErr(ci)) return ci; ci -= 1; }
    if (a.length > 2) { ord = num(a[2]); if (isErr(ord)) return ord; ord = ord >= 0 ? 1 : -1; }
    var out = rows.slice().sort(function (x, y) {
      var xv = x[ci], yv = y[ci];
      if (typeof xv === "number" && typeof yv === "number") return (xv - yv) * ord;
      return String(xv).localeCompare(String(yv)) * ord;
    });
    return { spill: out };
  };
  FUNCS.UNIQUE = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), seen = {}, out = [];
    rows.forEach(function (r) {
      var k = r.map(function (v) { return toText(v); }).join("\u0001");
      if (!seen[k]) { seen[k] = 1; out.push(r); }
    });
    return { spill: out };
  };

  FUNCS.CHOOSE = function (a) { var i = num(a[0]); if (isErr(i)) return i; i = Math.floor(i); return (i >= 1 && i < a.length) ? a[i] : ERR("#VALUE!"); };
  FUNCS.HYPERLINK = function (a) { return a.length > 1 ? a[1] : a[0]; };
  FUNCS.LOOKUP = function (a) {
    var lk = rangeCells(a[1]); if (!lk) return ERR("#VALUE!");
    var rt = a.length > 2 ? rangeCells(a[2]) : lk; if (!rt) return ERR("#VALUE!");
    var key = a[0], best = -1;
    for (var i = 0; i < lk.length; i++) {
      var v = lk[i], le = (typeof v === "number" && typeof key === "number") ? v <= key : toText(v).toLowerCase() <= toText(key).toLowerCase();
      if (le) best = i; else break;
    }
    return best < 0 ? ERR("#N/A") : rt[best];
  };
  FUNCS.XMATCH = function (a) {
    var lk = rangeCells(a[1]); if (!lk) return ERR("#VALUE!");
    var key = a[0], mode = a.length > 2 ? num(a[2]) : 0, best = -1, bv = null;
    function eq(v) { return (typeof v === "number" && typeof key === "number") ? v === key : toText(v).toLowerCase() === toText(key).toLowerCase(); }
    for (var i = 0; i < lk.length; i++) {
      var v = lk[i];
      if (eq(v)) return i + 1;
      if (typeof v === "number" && typeof key === "number") {
        if (mode === -1 && v < key && (bv === null || v > bv)) { bv = v; best = i; }
        if (mode === 1 && v > key && (bv === null || v < bv)) { bv = v; best = i; }
      }
    }
    return best < 0 ? ERR("#N/A") : best + 1;
  };
  FUNCS.TRANSPOSE = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), out = [];
    for (var c = 0; c < rows[0].length; c++) out.push(rows.map(function (r) { return r[c]; }));
    return { spill: out };
  };
  FUNCS.TAKE = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), n = num(a[1]); if (isErr(n)) return n;
    var out = n >= 0 ? rows.slice(0, n) : rows.slice(n);
    if (a.length > 2) { var k = num(a[2]); out = out.map(function (r) { return k >= 0 ? r.slice(0, k) : r.slice(k); }); }
    return out.length ? { spill: out } : ERR("#CALC!");
  };
  FUNCS.DROP = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), n = num(a[1]); if (isErr(n)) return n;
    var out = n >= 0 ? rows.slice(n) : rows.slice(0, rows.length + n);
    if (a.length > 2) { var k = num(a[2]); out = out.map(function (r) { return k >= 0 ? r.slice(k) : r.slice(0, r.length + k); }); }
    return out.length && out[0].length ? { spill: out } : ERR("#CALC!");
  };
  FUNCS.CHOOSECOLS = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), idx = [];
    for (var i = 1; i < a.length; i++) { var c = num(a[i]); if (isErr(c)) return c; if (c < 0) c = rows[0].length + c + 1; if (c < 1 || c > rows[0].length) return ERR("#VALUE!"); idx.push(c - 1); }
    return { spill: rows.map(function (r) { return idx.map(function (c) { return r[c]; }); }) };
  };
  FUNCS.CHOOSEROWS = function (a) {
    if (!a[0] || !a[0].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), out = [];
    for (var i = 1; i < a.length; i++) { var r = num(a[i]); if (isErr(r)) return r; if (r < 0) r = rows.length + r + 1; if (r < 1 || r > rows.length) return ERR("#VALUE!"); out.push(rows[r - 1]); }
    return { spill: out };
  };
  FUNCS.SORTBY = function (a) {
    if (!a[0] || !a[0].map || !a[1] || !a[1].map) return ERR("#VALUE!");
    var rows = rangeRows(a[0]), by = rangeCells(a[1]);
    if (by.length !== rows.length) return ERR("#VALUE!");
    var ord = a.length > 2 ? (num(a[2]) >= 0 ? 1 : -1) : 1;
    var idx = rows.map(function (r, i) { return i; });
    idx.sort(function (x, y) {
      var xv = by[x], yv = by[y];
      var d = (typeof xv === "number" && typeof yv === "number") ? xv - yv : String(xv).localeCompare(String(yv));
      return d * ord || x - y;
    });
    return { spill: idx.map(function (i) { return rows[i]; }) };
  };

  FUNCS["STDEV.S"] = FUNCS.STDEV;
  FUNCS["STDEV.P"] = FUNCS.STDEVP || function (a) { var f = flat(a); if (!f.length) return ERR("#DIV/0!"); var m = f.reduce(function (x, y) { return x + y; }, 0) / f.length; return Math.sqrt(f.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / f.length); };
  if (!FUNCS.STDEVP) FUNCS.STDEVP = FUNCS["STDEV.P"];
  FUNCS["MODE.SNGL"] = FUNCS.MODE;
  FUNCS["RANK.EQ"] = FUNCS.RANK;
  FUNCS["PERCENTILE.INC"] = FUNCS.PERCENTILE;
  FUNCS.AVERAGEIF = function (a) {
    var rg = rangeCells(a[0]), f = critFn(a[1]); if (!rg || !f) return ERR("#VALUE!");
    var av = a.length > 2 ? rangeCells(a[2]) : rg; if (!av) return ERR("#VALUE!");
    var t = 0, c = 0;
    for (var i = 0; i < rg.length; i++) { if (rg[i] === "" || rg[i] == null) continue; if (f(rg[i]) && typeof av[i] === "number") { t += av[i]; c++; } }
    return c ? t / c : ERR("#DIV/0!");
  };
  function ifsExt(a, isMax) {
    var tg = rangeCells(a[0]); if (!tg) return ERR("#VALUE!");
    var pairs = a.slice(1); if (pairs.length < 2 || pairs.length % 2) return ERR("#VALUE!");
    var sets = [];
    for (var i = 0; i < pairs.length; i += 2) { var v = rangeCells(pairs[i]), f = critFn(pairs[i + 1]); if (!v || !f) return ERR("#VALUE!"); sets.push({ v: v, f: f }); }
    var best = null;
    for (var r = 0; r < tg.length; r++) {
      var ok = true;
      for (var q = 0; q < sets.length; q++) { var x = sets[q].v[r]; if (x === "" || x == null || !sets[q].f(x)) { ok = false; break; } }
      if (ok && typeof tg[r] === "number") { if (best === null || (isMax ? tg[r] > best : tg[r] < best)) best = tg[r]; }
    }
    return best === null ? 0 : best;
  }
  FUNCS.MAXIFS = function (a) { return ifsExt(a, true); };
  FUNCS.MINIFS = function (a) { return ifsExt(a, false); };
  FUNCS.COUNTBLANK = function (a) { var rg = rangeCells(a[0]); if (!rg) return ERR("#VALUE!"); var c = 0; rg.forEach(function (v) { if (v === "" || v == null) c++; }); return c; };
  FUNCS.AVERAGEA = function (a) {
    var t = 0, c = 0;
    a.forEach(function (x) {
      var cs = rangeCells(x);
      if (cs) cs.forEach(function (v) { if (v === "" || v == null) return; c++; if (typeof v === "number") t += v; else if (v === true) t += 1; });
      else if (typeof x === "number") { t += x; c++; }
    });
    return c ? t / c : ERR("#DIV/0!");
  };
  FUNCS["RANK.AVG"] = function (a) {
    var f = flat([a[1]]), n = num(a[0]); if (isErr(n)) return n;
    var asc = a.length > 2 && num(a[2]) !== 0;
    var better = 0, eq = 0;
    f.forEach(function (v) { if (v === n) eq++; else if (asc ? v < n : v > n) better++; });
    return eq ? better + (eq + 1) / 2 : ERR("#N/A");
  };
  FUNCS["MODE.MULT"] = function (a) {
    var f = flat(a), freq = {}, mx = 0, order = [];
    f.forEach(function (v) { if (!(v in freq)) { freq[v] = 0; order.push(v); } freq[v]++; if (freq[v] > mx) mx = freq[v]; });
    if (mx < 2) return ERR("#N/A");
    return { spill: order.filter(function (v) { return freq[v] === mx; }).map(function (v) { return [v]; }) };
  };

  FUNCS.PROPER = function (a) { return toText(a[0]).toLowerCase().replace(/(^|[^A-Za-z])([a-z])/g, function (m0, p1, p2) { return p1 + p2.toUpperCase(); }); };
  FUNCS.CLEAN = function (a) { return toText(a[0]).replace(/[\u0000-\u001f]/g, ""); };
  FUNCS.VALUE = function (a) { if (typeof a[0] === "number") return a[0]; var t = toText(a[0]).trim().replace(/,/g, ""); if (t === "" || isNaN(Number(t))) return ERR("#VALUE!"); return Number(t); };
  FUNCS.NUMBERVALUE = function (a) {
    var t = toText(a[0]).replace(/\s/g, ""), dec = a.length > 1 ? toText(a[1]) : ".", grp = a.length > 2 ? toText(a[2]) : ",";
    if (grp) t = t.split(grp).join("");
    if (dec && dec !== ".") t = t.split(dec).join(".");
    if (t === "" || isNaN(Number(t))) return ERR("#VALUE!");
    return Number(t);
  };
  FUNCS.CHAR = function (a) { var n = num(a[0]); if (isErr(n)) return n; return (n < 1 || n > 255) ? ERR("#VALUE!") : String.fromCharCode(n); };
  FUNCS.UNICHAR = function (a) { var n = num(a[0]); if (isErr(n)) return n; return (n < 1 || n > 1114111) ? ERR("#VALUE!") : String.fromCodePoint(n); };
  FUNCS.T = function (a) { return typeof a[0] === "string" ? a[0] : ""; };
  function tdelim(text, d, inst, ci, fromEnd) {
    var hay = ci ? text.toLowerCase() : text, nd = ci ? d.toLowerCase() : d, idx = -1, pos = 0, cnt = 0;
    if (!nd) return fromEnd ? text.length : 0;
    if (inst < 0) { pos = hay.length; for (var k = 0; k < -inst; k++) { idx = hay.lastIndexOf(nd, pos - 1); if (idx < 0) return -1; pos = idx; } return idx; }
    for (;;) { idx = hay.indexOf(nd, pos); if (idx < 0) return -1; cnt++; if (cnt === inst) return idx; pos = idx + nd.length; }
  }
  function tbaf(a, after) {
    var text = toText(a[0]), d = toText(a[1]), inst = a.length > 2 ? num(a[2]) : 1; if (isErr(inst)) return inst;
    var ci = a.length > 3 && num(a[3]) === 1, nf = a.length > 5 ? a[5] : ERR("#N/A");
    if (inst === 0) return ERR("#VALUE!");
    var i = tdelim(text, d, inst, ci);
    if (i < 0) return nf;
    return after ? text.slice(i + d.length) : text.slice(0, i);
  }
  FUNCS.TEXTBEFORE = function (a) { return tbaf(a, false); };
  FUNCS.TEXTAFTER = function (a) { return tbaf(a, true); };
  FUNCS.TEXTSPLIT = function (a) {
    var text = toText(a[0]), cd = toText(a[1]);
    var rd = a.length > 2 && a[2] !== "" && typeof a[2] !== "object" ? toText(a[2]) : null;
    var rows = rd ? text.split(rd) : [text];
    var out = rows.map(function (r) { return cd ? r.split(cd) : [r]; });
    var w = 0; out.forEach(function (r) { if (r.length > w) w = r.length; });
    out = out.map(function (r) { while (r.length < w) r.push(ERR("#N/A")); return r; });
    return { spill: out };
  };

  function dowOf(sv) { return new Date((sv - SERIAL0) * DAY_MS).getUTCDay(); }
  function holSet(arg) { var set = {}; if (arg) { var cs = rangeCells(arg); if (cs) cs.forEach(function (v) { if (typeof v === "number") set[Math.floor(v)] = 1; }); else if (typeof arg === "number") set[Math.floor(arg)] = 1; } return set; }
  function weekendSet(w) {
    var set = [0, 0, 0, 0, 0, 0, 0]; // index = getUTCDay (0=Sun)
    if (w === undefined || w === "") w = 1;
    if (typeof w === "string") { if (!/^[01]{7}$/.test(w)) return null; for (var i = 0; i < 7; i++) if (w[i] === "1") set[(i + 1) % 7] = 1; return set; }
    var c = Math.floor(w);
    if (c >= 1 && c <= 7) { var a1 = [6, 0, 1, 2, 3, 4, 5][c - 1]; set[a1] = 1; set[(a1 + 1) % 7] = 1; return set; }
    if (c >= 11 && c <= 17) { set[(c - 11 + 1) % 7] = 1; return set; }
    return null;
  }
  function netDays(a, intl) {
    var s = serialArg(a[0]), e = serialArg(a[1]); if (isErr(s) || isErr(e)) return ERR("#VALUE!");
    var wk = weekendSet(intl ? a[2] : 1); if (!wk) return ERR("#VALUE!");
    var hol = holSet(intl ? a[3] : a[2]), sign = 1;
    if (e < s) { var t0 = s; s = e; e = t0; sign = -1; }
    var c = 0;
    for (var d = s; d <= e; d++) if (!wk[dowOf(d)] && !hol[d]) c++;
    return sign * c;
  }
  FUNCS.NETWORKDAYS = function (a) { return netDays(a, false); };
  FUNCS["NETWORKDAYS.INTL"] = function (a) { return netDays(a, true); };
  function workDays(a, intl) {
    var s = serialArg(a[0]), k = num(a[1]); if (isErr(s) || isErr(k)) return ERR("#VALUE!");
    var wk = weekendSet(intl ? a[2] : 1); if (!wk) return ERR("#VALUE!");
    var hol = holSet(intl ? a[3] : a[2]), step = k >= 0 ? 1 : -1, left = Math.abs(Math.trunc(k)), cur = s;
    while (left > 0) { cur += step; if (!wk[dowOf(cur)] && !hol[cur]) left--; }
    return cur;
  }
  FUNCS.WORKDAY = function (a) { return workDays(a, false); };
  FUNCS["WORKDAY.INTL"] = function (a) { return workDays(a, true); };
  FUNCS.TIME = function (a) { var h = num(a[0]), m = num(a[1]), sc = num(a[2]); if (isErr(h) || isErr(m) || isErr(sc)) return ERR("#VALUE!"); var t = (h * 3600 + m * 60 + sc) / 86400; return t - Math.floor(t); };
  function secsOf(v) { var n = num(v); if (isErr(n)) return n; var f = n - Math.floor(n); return Math.round(f * 86400); }
  FUNCS.HOUR = function (a) { var x = secsOf(a[0]); return isErr(x) ? x : Math.floor(x / 3600) % 24; };
  FUNCS.MINUTE = function (a) { var x = secsOf(a[0]); return isErr(x) ? x : Math.floor(x / 60) % 60; };
  FUNCS.SECOND = function (a) { var x = secsOf(a[0]); return isErr(x) ? x : x % 60; };
  FUNCS.TIMEVALUE = function (a) { var m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(toText(a[0]).trim()); return m ? ((+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] || 0))) / 86400 : ERR("#VALUE!"); };
  FUNCS.WEEKNUM = function (a) {
    var sv = serialArg(a[0]); if (isErr(sv)) return sv;
    var t = a.length > 1 ? num(a[1]) : 1, y = serialToYMD(sv).y, jan1 = ymdToSerial(y, 1, 1);
    var startDow = t === 2 ? 1 : 0; // week begins Sunday(0) or Monday(1)
    var j1 = (dowOf(jan1) - startDow + 7) % 7;
    return Math.floor((sv - jan1 + j1) / 7) + 1;
  };
  FUNCS.ISOWEEKNUM = function (a) {
    var sv = serialArg(a[0]); if (isErr(sv)) return sv;
    var d = (dowOf(sv) + 6) % 7; // Mon=0
    var thu = sv - d + 3, y = serialToYMD(thu).y, j1 = ymdToSerial(y, 1, 1);
    return Math.floor((thu - j1) / 7) + 1;
  };
  FUNCS.DAYS360 = function (a) {
    var s = serialArg(a[0]), e = serialArg(a[1]); if (isErr(s) || isErr(e)) return ERR("#VALUE!");
    var A = serialToYMD(s), B = serialToYMD(e), us = a.length > 2 && truthy(a[2]);
    var d1 = A.d, d2 = B.d;
    function eom(ymd) { return ymd.d === new Date(Date.UTC(ymd.y, ymd.m, 0)).getUTCDate(); }
    if (us) { if (A.m === 2 && eom(A)) { d1 = 30; if (B.m === 2 && eom(B)) d2 = 30; } if (d2 === 31 && d1 >= 30) d2 = 30; if (d1 === 31) d1 = 30; }
    else { if (d1 === 31) d1 = 30; if (d2 === 31) d2 = 30; }
    return (B.y - A.y) * 360 + (B.m - A.m) * 30 + (d2 - d1);
  };
  FUNCS.YEARFRAC = function (a) {
    var s = serialArg(a[0]), e = serialArg(a[1]); if (isErr(s) || isErr(e)) return ERR("#VALUE!");
    if (e < s) { var t0 = s; s = e; e = t0; }
    var basis = a.length > 2 ? num(a[2]) : 0;
    if (basis === 0) return FUNCS.DAYS360([s, e, true]) / 360;
    if (basis === 4) return FUNCS.DAYS360([s, e, false]) / 360;
    if (basis === 2) return (e - s) / 360;
    if (basis === 3) return (e - s) / 365;
    var A = serialToYMD(s), B = serialToYMD(e), tot = 0, n = B.y - A.y + 1;
    for (var y = A.y; y <= B.y; y++) tot += (ymdToSerial(y + 1, 1, 1) - ymdToSerial(y, 1, 1));
    return (e - s) / (tot / n);
  };
  var _wd = FUNCS.WEEKDAY;
  FUNCS.WEEKDAY = function (a) {
    var t = a.length > 1 ? num(a[1]) : 1;
    if (t === 3) { var sv = serialArg(a[0]); return isErr(sv) ? sv : (dowOf(sv) + 6) % 7; }
    return _wd(a);
  };

  FUNCS.NA = function () { return ERR("#N/A"); };
  FUNCS.ISNA = function (a) { return isErr(a[0]) && a[0].err === "#N/A"; };
  FUNCS.ISERR = function (a) { return isErr(a[0]) && a[0].err !== "#N/A"; };
  FUNCS.N = function (a) { var v = a[0]; if (typeof v === "number") return v; if (v === true) return 1; return 0; };
  FUNCS["ERROR.TYPE"] = function (a) { if (!isErr(a[0])) return ERR("#N/A"); var m = { "#NULL!": 1, "#DIV/0!": 2, "#VALUE!": 3, "#REF!": 4, "#NAME?": 5, "#NUM!": 6, "#N/A": 7 }; return m[a[0].err] || ERR("#N/A"); };

  // أسماء بديلة بالعربي لبعض الدوال
  FUNCS["جمع"] = FUNCS.SUM; FUNCS["متوسط"] = FUNCS.AVERAGE; FUNCS["أكبر"] = FUNCS.MAX; FUNCS["أصغر"] = FUNCS.MIN; FUNCS["عد"] = FUNCS.COUNT;
  FUNCS["لو"] = FUNCS.IF; FUNCS["عد_لو"] = FUNCS.COUNTIF; FUNCS["جمع_لو"] = FUNCS.SUMIF; FUNCS["طول"] = FUNCS.LEN;

  function mkRange(ps, a, b) {
    var cells = cellsInRange(a, b), map = {}, vals = [];
    cells.forEach(function (ad) { var v = ps.getCell(ad, ps.depth); if (isErr(v)) v = ""; map[ad] = v; if (typeof v === "number") vals.push(v); });
    return { list: vals, map: map, a: a, b: b };
  }
  function shiftAddr(ad, dr, dc) {
    var m = /^([A-Z])([0-9]+)$/.exec(ad); if (!m) return null;
    var c = colToNum(m[1]) + dc, r = +m[2] + dr;
    if (c < 0 || c >= COLS.length || r < 1) return null;
    return numToCol(c) + r;
  }
  function callFunc(name, args, ps, base) {
    if (name === "INDIRECT" || name === "OFFSET") {
      for (var k = 0; k < args.length; k++) if (isErr(args[k])) return args[k];
      if (!ps) return ERR("#VALUE!");
      if (name === "INDIRECT") {
        var t = toText(args[0]).replace(/\$/g, "").toUpperCase().trim();
        var m2 = /^([A-Z][0-9]+):([A-Z][0-9]+)$/.exec(t);
        if (m2) return mkRange(ps, m2[1], m2[2]);
        if (/^[A-Z][0-9]+$/.test(t)) return ps.getCell(t, ps.depth);
        return ERR("#REF!");
      }
      if (!base) return ERR("#REF!");
      var dr = num(args[1]), dc = num(args[2]); if (isErr(dr)) return dr; if (isErr(dc)) return dc;
      var h = args.length > 3 ? num(args[3]) : 1, w = args.length > 4 ? num(args[4]) : 1;
      var tl = shiftAddr(base, dr, dc), br = tl && shiftAddr(tl, h - 1, w - 1);
      if (!tl || !br) return ERR("#REF!");
      if (tl === br) return ps.getCell(tl, ps.depth);
      return mkRange(ps, tl, br);
    }
    var f = FUNCS[name];
    if (!f) return ERR("#NAME?");
    if (name !== "IFERROR" && name !== "IF" && name !== "ISERROR" && name !== "IFNA" && name !== "ISNA" && name !== "ISERR" && name !== "ERROR.TYPE") for (var i = 0; i < args.length; i++) if (isErr(args[i])) return args[i];
    var out = f(args);
    if (out && out.list !== undefined && out.map !== undefined) return ERR("#VALUE!");
    return out;
  }

  /* ---------- sheet ---------- */
  function makeSheet(raw) {
    raw = raw || {};
    var cache = {}, busy = {}, spillMap = {};
    function getCell(addr, depth) {
      addr = addr.toUpperCase();
      if (addr in cache) return cache[addr];
      if (busy[addr] || (depth || 0) > 40) { cache[addr] = ERR("#REF!"); return cache[addr]; }
      var v = raw[addr];
      if (v == null || v === "") { if (addr in spillMap) { cache[addr] = spillMap[addr]; return cache[addr]; } cache[addr] = ""; return ""; }
      var s = String(v).trim();
      if (s.charAt(0) !== "=") {
        var n = s === "" ? "" : (isNaN(Number(s)) || s.length > 15 ? s : Number(s));
        cache[addr] = n; return n;
      }
      busy[addr] = true;
      var toks = tokenize(s.slice(1));
      var out;
      if (!toks) out = ERR("#NAME?");
      else {
        var p = new Parser(toks, getCell, (depth || 0) + 1);
        out = p.parseExpr();
        if (p.i < toks.length) out = ERR("#VALUE!");
      }
      busy[addr] = false;
      if (out && out.spill) {
        var sm = /^([A-H])([0-9]+)$/.exec(addr), sc0 = colToNum(sm[1]), sr0 = +sm[2], blocked = false;
        out.spill.forEach(function (row, rr) {
          row.forEach(function (tv, cc) {
            if (typeof tv === "number") { var tr2 = Math.round(tv * 1e10) / 1e10; if (Math.abs(tv - tr2) < 1e-11) tv = tr2; }
            if (sc0 + cc >= COLS.length) { blocked = true; return; }
            var ta = numToCol(sc0 + cc) + (sr0 + rr);
            if (ta === addr) { cache[addr] = tv; return; }
            var traw = raw[ta];
            if (traw != null && String(traw).trim() !== "") { blocked = true; return; }
            spillMap[ta] = tv;
          });
        });
        if (blocked) { cache[addr] = ERR("#SPILL!"); return cache[addr]; }
        return cache[addr];
      }
      if (typeof out === "number") { var sn = Math.round(out * 1e10) / 1e10; if (Math.abs(out - sn) < 1e-11) out = sn; }
      cache[addr] = out;
      return out;
    }
    return {
      get: getCell,
      display: function (addr) {
        var v = getCell(addr);
        if (isErr(v)) return v.err;
        if (v === "") return "";
        if (v === true) return "TRUE";
        if (v === false) return "FALSE";
        if (typeof v === "number") {
          var r = Math.round(v * 1e6) / 1e6;
          return String(r);
        }
        return String(v);
      },
      raw: function (addr) { var v = raw[addr.toUpperCase()]; return v == null ? "" : String(v); }
    };
  }

  function evaluate(formula, raw) {
    var sh = makeSheet(raw || {});
    return (function () {
      var s = String(formula).trim();
      if (s.charAt(0) === "=") s = s.slice(1);
      var toks = tokenize(s);
      if (!toks) return ERR("#NAME?");
      var p = new Parser(toks, sh.get, 0);
      var out = p.parseExpr();
      if (p.i < toks.length) return ERR("#VALUE!");
      if (typeof out === "number") { var sn = Math.round(out * 1e10) / 1e10; if (Math.abs(out - sn) < 1e-11) out = sn; }
      return out;
    })();
  }

  var FX = { makeSheet: makeSheet, evaluate: evaluate, cellsInRange: cellsInRange, isErr: isErr, COLS: COLS };
  FX.H = { num: num, ERR: ERR, flat: flat, isErr: isErr }; FX.FUNCS = FUNCS;
  FX.ext = function (o) { Object.keys(o).forEach(function (k) { FUNCS[k] = o[k]; }); };
  if (typeof module !== "undefined" && module.exports) module.exports = FX;
  else root.FX = FX;
})(typeof window !== "undefined" ? window : globalThis);
