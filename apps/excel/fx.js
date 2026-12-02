/* fx.js - محرك معادلات مصغّر شبيه بإكسل: مراجع خلايا، نطاقات، دوال شائعة، أخطاء بنمط إكسل */
(function (root) {
  "use strict";

  var COLS = "ABCDEFGH";

  function colToNum(c) { return COLS.indexOf(c.toUpperCase()); }
  function numToCol(n) { return COLS[n]; }
  function isRef(s) { return /^[A-Za-z][1-9][0-9]?$/.test(s); }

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
      if (ch === " " || ch === "\t") { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        var m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
        toks.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if (/[A-Za-zء-ي_]/.test(ch)) {
        var w = /^[A-Za-zء-ي_][A-Za-zء-ي0-9_.]*/.exec(s.slice(i))[0];
        // cell ref like A1 or range A1:B5
        var rest = s.slice(i);
        var rm = /^([A-Za-z][1-9][0-9]?)(:([A-Za-z][1-9][0-9]?))?/.exec(rest);
        if (rm && !/^[A-Za-zء-ي_][A-Za-zء-ي0-9_.]*\(/.test(rest)) {
          if (rm[3]) { toks.push({ t: "range", a: rm[1].toUpperCase(), b: rm[3].toUpperCase() }); i += rm[0].length; }
          else { toks.push({ t: "cell", v: rm[1].toUpperCase() }); i += rm[1].length; }
          continue;
        }
        toks.push({ t: "word", v: w.toUpperCase() }); i += w.length; continue;
      }
      if ("+-*/^(),%".indexOf(ch) >= 0) { toks.push({ t: "op", v: ch }); i++; continue; }
      if (ch === "=" && toks.length === 0) { i++; continue; } // leading =
      return null; // unknown char
    }
    return toks;
  }

  /* ---------- parser / evaluator (recursive descent) ---------- */
  function Parser(toks, getCell, depth) {
    this.t = toks; this.i = 0; this.getCell = getCell; this.depth = depth || 0;
  }
  Parser.prototype.peek = function () { return this.t[this.i]; };
  Parser.prototype.next = function () { return this.t[this.i++]; };

  Parser.prototype.parseExpr = function () {
    var v = this.parseTerm();
    while (this.peek() && this.peek().t === "op" && (this.peek().v === "+" || this.peek().v === "-")) {
      var op = this.next().v, r = this.parseTerm();
      if (isErr(v)) return v; if (isErr(r)) return r;
      if (typeof v !== "number" || typeof r !== "number") return ERR("#VALUE!");
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  Parser.prototype.parseTerm = function () {
    var v = this.parseFactor();
    while (this.peek() && this.peek().t === "op" && (this.peek().v === "*" || this.peek().v === "/")) {
      var op = this.next().v, r = this.parseFactor();
      if (isErr(v)) return v; if (isErr(r)) return r;
      if (typeof v !== "number" || typeof r !== "number") return ERR("#VALUE!");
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
      if (typeof v !== "number" || typeof r !== "number") return ERR("#VALUE!");
      v = Math.pow(v, r);
    }
    while (this.peek() && this.peek().t === "op" && this.peek().v === "%") {
      this.next();
      if (isErr(v)) return v;
      if (typeof v !== "number") return ERR("#VALUE!");
      v = v / 100;
    }
    return v;
  };
  Parser.prototype.parseAtom = function () {
    var tk = this.next();
    if (!tk) return ERR("#VALUE!");
    if (tk.t === "num") return tk.v;
    if (tk.t === "cell") {
      var cv = this.getCell(tk.v, this.depth);
      if (isErr(cv)) return cv;
      if (cv === "" || cv == null) return 0;
      if (typeof cv === "number") return cv;
      return ERR("#VALUE!");
    }
    if (tk.t === "range") return ERR("#VALUE!"); // range outside function
    if (tk.t === "op" && tk.v === "-") {
      var n = this.parseAtom();
      if (isErr(n)) return n;
      if (typeof n !== "number") return ERR("#VALUE!");
      return -n;
    }
    if (tk.t === "op" && tk.v === "(") {
      var inner = this.parseExpr();
      if (!this.peek() || this.peek().v !== ")") return ERR("#VALUE!");
      this.next();
      return inner;
    }
    if (tk.t === "word") {
      if (!this.peek() || this.peek().v !== "(") return ERR("#NAME?");
      this.next(); // (
      var args = [];
      if (this.peek() && this.peek().v !== ")") {
        for (;;) {
          args.push(this.parseArg());
          if (this.peek() && this.peek().v === ",") { this.next(); continue; }
          break;
        }
      }
      if (!this.peek() || this.peek().v !== ")") return ERR("#VALUE!");
      this.next(); // )
      return callFunc(tk.v, args);
    }
    return ERR("#VALUE!");
  };
  // argument may be a range or an expression
  Parser.prototype.parseArg = function () {
    if (this.peek() && this.peek().t === "range") {
      var rg = this.next();
      var vals = [], cells = cellsInRange(rg.a, rg.b), self = this;
      cells.forEach(function (a) {
        var v = self.getCell(a, self.depth);
        if (!isErr(v) && typeof v === "number") vals.push(v);
      });
      return { list: vals };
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

  var FUNCS = {
    SUM: function (a) { return flat(a).reduce(function (x, y) { return x + y; }, 0); },
    AVERAGE: function (a) { var f = flat(a); return f.length ? f.reduce(function (x, y) { return x + y; }, 0) / f.length : ERR("#DIV/0!"); },
    MAX: function (a) { var f = flat(a); return f.length ? Math.max.apply(null, f) : 0; },
    MIN: function (a) { var f = flat(a); return f.length ? Math.min.apply(null, f) : 0; },
    COUNT: function (a) { return flat(a).length; },
    ABS: function (a) { return typeof a[0] === "number" ? Math.abs(a[0]) : ERR("#VALUE!"); },
    ROUND: function (a) {
      if (typeof a[0] !== "number") return ERR("#VALUE!");
      var d = typeof a[1] === "number" ? a[1] : 0, p = Math.pow(10, d);
      return Math.round(a[0] * p) / p;
    }
  };
  // أسماء بديلة بالعربي لبعض الدوال
  FUNCS["جمع"] = FUNCS.SUM; FUNCS["متوسط"] = FUNCS.AVERAGE; FUNCS["أكبر"] = FUNCS.MAX; FUNCS["أصغر"] = FUNCS.MIN; FUNCS["عد"] = FUNCS.COUNT;

  function callFunc(name, args) {
    var f = FUNCS[name];
    if (!f) return ERR("#NAME?");
    for (var i = 0; i < args.length; i++) if (isErr(args[i])) return args[i];
    return f(args);
  }

  /* ---------- sheet ---------- */
  // raw: {A1:"12", B2:"=A1*2"} -> values computed lazily with cycle guard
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
        var n = s === "" ? "" : (isNaN(Number(s)) ? s : Number(s));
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
      cache[addr] = out;
      return out;
    }
    return {
      get: getCell,
      display: function (addr) {
        var v = getCell(addr);
        if (isErr(v)) return v.err;
        if (v === "") return "";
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
    return sh.get("A1") === undefined ? null : (function () {
      var s = String(formula).trim();
      if (s.charAt(0) === "=") s = s.slice(1);
      var toks = tokenize(s);
      if (!toks) return ERR("#NAME?");
      var p = new Parser(toks, sh.get, 0);
      var out = p.parseExpr();
      if (p.i < toks.length) return ERR("#VALUE!");
      return out;
    })();
  }

  var FX = { makeSheet: makeSheet, evaluate: evaluate, cellsInRange: cellsInRange, isErr: isErr, COLS: COLS };
  if (typeof module !== "undefined" && module.exports) module.exports = FX;
  else root.FX = FX;
})(typeof window !== "undefined" ? window : globalThis);
