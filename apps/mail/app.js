/* بريد مؤقت — الواجهة. المزوّد: Maildrop (GraphQL عام، من غير تسجيل). */
(function () {
  'use strict';

  var API = 'https://api.maildrop.cc/graphql';
  var DOMAIN = 'maildrop.cc';
  var LS_ADDR = 'tm_addr_v3';
  var LS_THEME = 'tm_theme_v1';
  var POLL_MS = 15000;

  var el = {
    address: document.getElementById('address'),
    status: document.getElementById('status'),
    list: document.getElementById('list'),
    skeleton: document.getElementById('skeleton'),
    empty: document.getElementById('empty'),
    count: document.getElementById('count'),
    btnCopy: document.getElementById('btnCopy'),
    btnCopy2: document.getElementById('btnCopy2'),
    btnNew: document.getElementById('btnNew'),
    btnRefresh: document.getElementById('btnRefresh'),
    btnTheme: document.getElementById('btnTheme'),
    reader: document.getElementById('reader'),
    btnBack: document.getElementById('btnBack'),
    rSubject: document.getElementById('rSubject'),
    rFrom: document.getElementById('rFrom'),
    rBody: document.getElementById('rBody'),
    toast: document.getElementById('toast')
  };

  var state = { name: null, msgs: [], seen: {}, timer: null, loading: false, firstLoad: true };

  /* ---------- أدوات ---------- */
  function ar(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function randName(len) {
    var chars = 'abcdefghijkmnpqrstuvwxyz23456789', out = '';
    var buf = new Uint8Array(len || 10);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (var i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    requestAnimationFrame(function () { el.toast.classList.add('show'); });
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      el.toast.classList.remove('show');
      setTimeout(function () { el.toast.hidden = true; }, 240);
    }, 2300);
  }
  function setStatus(msg, isErr) {
    el.status.textContent = msg;
    el.status.classList.toggle('err', !!isErr);
  }
  function when(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return String(ts).slice(0, 16);
    var mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'الآن';
    if (mins < 60) return 'من ' + ar(mins) + ' د';
    var h = Math.round(mins / 60);
    if (h < 24) return 'من ' + ar(h) + ' س';
    return ar(d.getDate()) + '/' + ar(d.getMonth() + 1);
  }
  function initial(from) {
    var s = clean(from || '?');
    var m = s.match(/[A-Za-z0-9\u0600-\u06FF]/);
    return (m ? m[0] : '?').toUpperCase();
  }
  function bodyOf(raw) {
    var s = String(raw || '');
    var i = s.indexOf('\r\n\r\n');
    var j = s.indexOf('\n\n');
    var cut = i >= 0 ? i + 4 : (j >= 0 ? j + 2 : 0);
    return s.slice(cut);
  }
  function gql(query) {
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query })
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      if (json.errors && json.errors.length) throw new Error(json.errors[0].message || 'API');
      return json.data;
    });
  }

  /* ---------- العنوان ---------- */
  function loadName() {
    var fromUrl = new URLSearchParams(location.search).get('a');
    var name = fromUrl || localStorage.getItem(LS_ADDR);
    if (!name || !/^[a-z0-9._-]{3,64}$/i.test(name)) name = randName(10);
    name = name.toLowerCase();
    localStorage.setItem(LS_ADDR, name);
    return name;
  }
  function paintAddress(flash) {
    el.address.textContent = state.name + '@' + DOMAIN;
    if (flash) {
      el.address.classList.remove('flash');
      void el.address.offsetWidth;
      el.address.classList.add('flash');
    }
  }

  /* ---------- الوارد ---------- */
  function fetchInbox() {
    if (state.loading || !state.name) return Promise.resolve();
    state.loading = true;
    el.btnRefresh.classList.add('loading');
    return gql('query{inbox(mailbox:"' + state.name + '"){id subject headerfrom date}}')
      .then(function (data) {
        var rows = (data && data.inbox) || [];
        state.msgs = rows.slice().sort(function (a, b) {
          return (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0);
        });
        var known = Object.keys(state.seen).length > 0;
        var fresh = state.msgs.filter(function (m) { return !state.seen[m.id]; });
        if (known && fresh.length) {
          toast(fresh.length === 1 ? 'وصلتك رسالة جديدة' : 'وصلتك ' + ar(fresh.length) + ' رسايل جديدة');
        }
        state.msgs.forEach(function (m) { state.seen[m.id] = 1; });
        paintInbox();
        setStatus('آخر تحديث ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) +
          ' · بيتحدّث لوحده كل ١٥ ثانية');
      })
      .catch(function (err) {
        setStatus('مش قادر أوصل للسيرفر دلوقتي — هحاول تاني لوحده. (' + err.message + ')', true);
      })
      .then(function () {
        state.loading = false;
        state.firstLoad = false;
        el.btnRefresh.classList.remove('loading');
        el.skeleton.hidden = true;
      });
  }

  function paintInbox() {
    el.list.innerHTML = '';
    el.count.textContent = String(state.msgs.length);
    if (!state.msgs.length) {
      el.empty.hidden = false;
      return;
    }
    el.empty.hidden = true;
    state.msgs.forEach(function (m, i) {
      var li = document.createElement('li');
      li.className = 'item';
      li.style.setProperty('--i', i);
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.innerHTML =
        '<span class="avatar" aria-hidden="true">' + esc(initial(m.headerfrom)) + '</span>' +
        '<span class="meta">' +
          '<span class="from" dir="ltr">' + esc(clean(m.headerfrom) || 'مرسل غير معروف') + '</span>' +
          '<span class="subj" dir="ltr">' + esc(clean(m.subject) || '(بدون عنوان)') + '</span>' +
        '</span>' +
        '<span class="time">' + esc(when(m.date)) + '</span>';
      li.addEventListener('click', function () { openMessage(m); });
      li.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMessage(m); }
      });
      el.list.appendChild(li);
    });
  }

  /* ---------- قراءة الرسالة ---------- */
  function openMessage(m) {
    el.rSubject.textContent = clean(m.subject) || '(بدون عنوان)';
    el.rFrom.textContent = clean(m.headerfrom) + ' · ' + (m.date || '');
    el.rBody.srcdoc = '<!doctype html><meta charset="utf-8"><body style="margin:0;font-family:system-ui,Tahoma,sans-serif">' +
      '<p style="padding:24px;color:#7a839c">بنجيب نص الرسالة…</p></body>';
    el.reader.hidden = false;
    document.body.style.overflow = 'hidden';

    gql('query{message(mailbox:"' + state.name + '",id:"' + m.id + '"){id subject headerfrom date data html}}')
      .then(function (data) {
        var msg = (data && data.message) || {};
        var body = msg.html
          ? '<base target="_blank">' + msg.html
          : '<pre style="white-space:pre-wrap;word-break:break-word;font:14px/1.7 system-ui,Tahoma,sans-serif;padding:18px;margin:0">' +
            esc(bodyOf(msg.data)) + '</pre>';
        el.rBody.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + body;
      })
      .catch(function (err) {
        el.rBody.srcdoc = '<!doctype html><meta charset="utf-8"><body style="font-family:Tahoma,sans-serif;padding:24px;color:#333">' +
          '<p>مش قادر أفتح الرسالة: ' + esc(err.message) + '</p></body>';
      });
  }
  function closeReader() {
    el.reader.hidden = true;
    el.rBody.srcdoc = '';
    document.body.style.overflow = '';
  }

  /* ---------- أفعال ---------- */
  function copyAddress() {
    var text = state.name + '@' + DOMAIN;
    var done = function () {
      el.btnCopy.classList.add('done');
      setTimeout(function () { el.btnCopy.classList.remove('done'); }, 1600);
      toast('اتنسخ ✓');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('انسخه بإيدك: ' + text); }
      document.body.removeChild(ta);
    }
  }

  function newAddress() {
    if (!confirm('هنسيب العنوان الحالي والرسايل اللي فيه ونعمل عنوان جديد. تمام؟')) return;
    state.name = randName(10);
    localStorage.setItem(LS_ADDR, state.name);
    state.msgs = []; state.seen = {}; state.loading = false; state.firstLoad = false;
    paintAddress(true);
    paintInbox();
    setStatus('عنوان جديد جاهز — ابعت عليه وهتلاقي الرسالة هنا.');
    toast('عنوان جديد ✓');
    fetchInbox();
    schedulePoll();
  }

  function schedulePoll() {
    clearInterval(state.timer);
    state.timer = setInterval(fetchInbox, POLL_MS);
  }

  /* ---------- المظهر ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(LS_THEME, t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f5f6fc' : '#07080f');
  }

  /* ---------- التشغيل ---------- */
  function boot() {
    applyTheme(localStorage.getItem(LS_THEME) || 'dark');
    state.name = loadName();
    paintAddress(false);
    paintInbox();

    fetchInbox().then(function () {
      var mid = new URLSearchParams(location.search).get('m');
      if (mid) {
        var mm = state.msgs.filter(function (x) { return x.id === mid; })[0];
        if (mm) openMessage(mm);
      }
    });
    schedulePoll();

    el.btnCopy.addEventListener('click', copyAddress);
    if (el.btnCopy2) el.btnCopy2.addEventListener('click', copyAddress);
    el.btnNew.addEventListener('click', newAddress);
    el.btnRefresh.addEventListener('click', function () { fetchInbox(); });
    el.btnBack.addEventListener('click', closeReader);
    el.reader.addEventListener('click', function (e) { if (e.target === el.reader) closeReader(); });
    el.btnTheme.addEventListener('click', function () {
      applyTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.reader.hidden) closeReader();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) fetchInbox();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
