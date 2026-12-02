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
      var cv = this.getCell(tk.v, this.depth);
      if (isErr(cv)) return cv;
      return cv;
    }
    if (tk.t === "range") return ERR("#VALUE!");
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
      var args = [];
      if (this.peek() && this.peek().v !== ")") {
        for (;;) {
          args.push(this.parseArg());
          if (this.peek() && this.peek().v === ",") { this.next(); continue; }
          break;
        }
      }
      if (!this.peek() || this.peek().v !== ")") return ERR("#VALUE!");
      this.next();
      return callFunc(tk.v, args, this);
    }
    return ERR("#VALUE!");
  };
  Parser.prototype.parseArg = function () {
    if (this.peek() && this.peek().t === "range") {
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
      return Math.round(v * p) / p;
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
  // أسماء بديلة بالعربي لبعض الدوال
  FUNCS["جمع"] = FUNCS.SUM; FUNCS["متوسط"] = FUNCS.AVERAGE; FUNCS["أكبر"] = FUNCS.MAX; FUNCS["أصغر"] = FUNCS.MIN; FUNCS["عد"] = FUNCS.COUNT;
  FUNCS["لو"] = FUNCS.IF; FUNCS["عد_لو"] = FUNCS.COUNTIF; FUNCS["جمع_لو"] = FUNCS.SUMIF; FUNCS["طول"] = FUNCS.LEN;

  function callFunc(name, args) {
    var f = FUNCS[name];
    if (!f) return ERR("#NAME?");
    if (name !== "IFERROR" && name !== "IF") for (var i = 0; i < args.length; i++) if (isErr(args[i])) return args[i];
    var out = f(args);
    if (out && out.list !== undefined && out.map !== undefined) return ERR("#VALUE!");
    return out;
  }

  /* ---------- sheet ---------- */
  function makeSheet(raw) {
    raw = raw || {};
    var cache = {}, busy = {};
    function getCell(addr, depth) {
      addr = addr.toUpperCase();
      if (addr in cache) return cache[addr];
      if (busy[addr] || (depth || 0) > 40) { cache[addr] = ERR("#REF!"); return cache[addr]; }
      var v = raw[addr];
      if (v == null || v === "") { cache[addr] = ""; return ""; }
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
  if (typeof module !== "undefined" && module.exports) module.exports = FX;
  else root.FX = FX;
})(typeof window !== "undefined" ? window : globalThis);
