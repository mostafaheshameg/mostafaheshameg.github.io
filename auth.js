/* Shared sign-in and sync for Mostafa Hesham's apps.
   One Firebase project, one user list. Apps keep working signed out.
   Usage in an app:
     <script src="https://mostafaheshameg.github.io/auth.js"></script>
     MHAuth.init({
       appId: 'daftar',
       getData: () => ({ ...object to store... }),
       applyData: (obj) => { ...restore from cloud copy... },
       container: document.querySelector('#auth-slot'), // optional, else a floating button
       legacyData: (doc) => null,   // optional: old-format data to migrate when no cloud copy exists
     });
     MHAuth.save();  // call after local data changes (debounced)
   The web config below is public by design. Firestore rules limit each user to their own document. */
(function () {
  'use strict';
  if (window.MHAuth) return;
  var CONFIG = {
    apiKey: 'AIzaSyDRhZUrlZ3KRVWPn2PTEeJ865aCoHlIGaE',
    authDomain: 'quran-app-1ef5a.firebaseapp.com',
    projectId: 'quran-app-1ef5a',
    storageBucket: 'quran-app-1ef5a.firebasestorage.app',
    messagingSenderId: '515446636390',
    appId: '1:515446636390:web:037d48b468166740c552a7'
  };
  var BASE = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var opts = null, auth = null, db = null, user = null, loading = null, timer = null, applying = false;
  var listeners = [], btn = null, sheet = null;

  var MSG = {
    'auth/invalid-email': 'البريد الإلكتروني غير صحيح.',
    'auth/missing-password': 'اكتب كلمة المرور.',
    'auth/weak-password': 'كلمة المرور ضعيفة. استخدم ٦ أحرف على الأقل.',
    'auth/email-already-in-use': 'البريد ده مسجّل قبل كده. جرّب تسجيل الدخول.',
    'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة.',
    'auth/wrong-password': 'البريد أو كلمة المرور غير صحيحة.',
    'auth/user-not-found': 'مفيش حساب بالبريد ده.',
    'auth/too-many-requests': 'محاولات كتير. استنى شوية وحاول تاني.',
    'auth/network-request-failed': 'مفيش اتصال بالإنترنت.',
    'auth/popup-closed-by-user': 'اتقفلت نافذة جوجل قبل ما تكمل.',
    'auth/popup-blocked': 'المتصفح منع نافذة جوجل. اسمح بالنوافذ وحاول تاني.',
    'auth/operation-not-allowed': 'الطريقة دي لسه مش متفعّلة.',
    'auth/web-storage-unsupported': 'المتصفح ده مانع التخزين. جرّب متصفح تاني أو سجّل بالبريد.',
    'auth/unauthorized-domain': 'الدومين ده مش مسموح له بتسجيل الدخول.'
  };
  function errText(e) { return (e && MSG[e.code]) || 'حصلت مشكلة. حاول تاني.'; }

  function load() {
    if (auth) return Promise.resolve(true);
    if (loading) return loading;
    if (!navigator.onLine) return Promise.resolve(false);
    loading = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']
      .reduce(function (chain, file) {
        return chain.then(function () {
          if (window.firebase && file === 'firebase-app-compat.js') return;
          return new Promise(function (res, rej) {
            var s = document.createElement('script'); s.src = BASE + file; s.onload = res; s.onerror = rej; document.head.appendChild(s);
          });
        });
      }, Promise.resolve())
      .then(function () {
        var app = firebase.apps.length ? firebase.app() : firebase.initializeApp(CONFIG);
        auth = firebase.auth(app); db = firebase.firestore(app);
        auth.onAuthStateChanged(onUser);
        try { auth.getRedirectResult().catch(function () {}); } catch (e) {}
        return true;
      })
      .catch(function () { loading = null; return false; });
    return loading;
  }

  function docRef() { return db.collection('users').doc(user.uid); }

  function onUser(u) {
    user = u || null;
    paintBtn();
    listeners.forEach(function (fn) { try { fn(user); } catch (e) {} });
    if (user && opts) pull();
  }

  function pull() {
    var id = opts.appId;
    docRef().get().then(function (snap) {
      var all = snap.exists ? (snap.data().apps || {}) : {};
      var mine = all[id];
      if (mine && mine.data) {
        applying = true;
        try { opts.applyData(mine.data); } finally { applying = false; }
      } else {
        var legacy = null;
        try { legacy = opts.legacyData && snap.exists ? opts.legacyData(snap.data()) : null; } catch (e) {}
        if (legacy) {
          applying = true;
          try { opts.applyData(legacy); } finally { applying = false; }
        }
        push();
      }
    }).catch(function () { /* offline or rules: local data keeps working */ });
  }

  function push() {
    if (!user || !db || !opts || applying) return;
    var data;
    try { data = opts.getData(); } catch (e) { return; }
    var patch = { apps: {} };
    patch.apps[opts.appId] = { data: data, updatedAt: Date.now() };
    docRef().set(patch, { merge: true }).catch(function () { /* next change retries */ });
  }

  function save() {
    if (!user || applying) return;
    clearTimeout(timer);
    timer = setTimeout(push, 1500);
  }

  function ensure() { return load(); }

  var FALLBACK = { 'auth/popup-blocked': 1, 'auth/operation-not-supported-in-this-environment': 1, 'auth/web-storage-unsupported': 1, 'auth/cancelled-popup-request': 0 };
  var IN_APP = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|musical_ly|TikTok|WhatsApp|; wv\)/i;
  function inApp() { return IN_APP.test(navigator.userAgent || ''); }
  function google() {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      var provider = new firebase.auth.GoogleAuthProvider();
      return auth.signInWithPopup(provider).then(function () { return { ok: true }; }, function (e) {
        if (e && FALLBACK[e.code]) {
          return auth.signInWithRedirect(provider).then(function () { return { ok: true, text: 'جارٍ التحويل إلى جوجل...' }; }, function (e2) { return { ok: false, text: errText(e2) }; });
        }
        return { ok: false, text: errText(e) };
      });
    });
  }
  function emailIn(email, pass) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.signInWithEmailAndPassword(email, pass).then(function () { return { ok: true }; }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function emailUp(email, pass) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.createUserWithEmailAndPassword(email, pass).then(function () { return { ok: true }; }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function reset(email) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.sendPasswordResetEmail(email).then(function () { return { ok: true, text: 'بعتنا لك رابط تغيير كلمة المرور على بريدك.' }; }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function out() { return auth ? auth.signOut() : Promise.resolve(); }

  /* ---------- UI ---------- */
  function css() {
    if (document.getElementById('mha-css')) return;
    var st = document.createElement('style'); st.id = 'mha-css';
    st.textContent = [
      '.mha-btn{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:0 14px;border:1px solid rgba(128,128,128,.35);border-radius:999px;background:#fff;color:#1f2a2e;font:600 14px/1 system-ui,Tahoma,Arial,sans-serif;cursor:pointer}',
      '.mha-float{position:fixed;top:10px;left:10px;z-index:9998;box-shadow:0 2px 10px rgba(0,0,0,.15)}',
      '.mha-back{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}',
      '.mha-sheet{width:100%;max-width:440px;max-height:92vh;overflow:auto;background:#fff;color:#1f2a2e;border-radius:20px 20px 0 0;padding:20px 18px 26px;direction:rtl;font:16px/1.7 system-ui,Tahoma,Arial,sans-serif}',
      '.mha-sheet h2{margin:0 0 4px;font-size:20px}',
      '.mha-sheet p{margin:0 0 12px;color:#5c6a6f;font-size:14px}',
      '.mha-sheet input{box-sizing:border-box;width:100%;min-height:46px;margin:0 0 10px;padding:0 12px;border:1px solid #c9d0d2;border-radius:12px;font:inherit;background:#fff;color:#1f2a2e}',
      '.mha-b{box-sizing:border-box;width:100%;min-height:46px;margin:0 0 10px;border:0;border-radius:12px;font:700 16px system-ui,Tahoma,Arial,sans-serif;cursor:pointer;background:#0f766e;color:#fff}',
      '.mha-b.alt{background:#fff;color:#1f2a2e;border:1px solid #c9d0d2}',
      '.mha-link{display:block;background:none;border:0;color:#0f766e;font:600 14px system-ui,Tahoma,Arial,sans-serif;cursor:pointer;padding:6px 0;min-height:36px}',
      '.mha-msg{min-height:22px;margin:0 0 8px;font-size:14px;color:#b42318}.mha-msg.ok{color:#0f766e}',
      '.mha-sep{display:flex;align-items:center;gap:10px;margin:6px 0 12px;color:#8a979b;font-size:13px}.mha-sep:before,.mha-sep:after{content:"";flex:1;height:1px;background:#d9dfe0}',
      '@media (prefers-color-scheme:dark){.mha-btn,.mha-sheet{background:#1b2326;color:#eef2f2}.mha-sheet input{background:#222c2f;color:#eef2f2;border-color:#3a484c}.mha-b.alt{background:#1b2326;color:#eef2f2;border-color:#3a484c}.mha-sheet p{color:#a5b3b7}}'
    ].join('');
    document.head.appendChild(st);
  }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    for (var k in (props || {})) { if (k === 'text') n.textContent = props[k]; else n.setAttribute(k, props[k]); }
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function paintBtn() {
    if (!btn) return;
    btn.textContent = user ? (user.displayName || user.email || 'حسابي').split(' ')[0] : 'تسجيل الدخول';
    btn.setAttribute('aria-label', user ? 'حسابي' : 'تسجيل الدخول');
  }
  function close() { if (sheet) { sheet.remove(); sheet = null; } }
  function open() {
    css(); close();
    var msg = el('p', { 'class': 'mha-msg', role: 'status' });
    var back = el('div', { 'class': 'mha-back' });
    var box = el('div', { 'class': 'mha-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'الحساب' });
    back.appendChild(box); sheet = back;
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    function show(t, ok) { msg.textContent = t || ''; msg.className = 'mha-msg' + (ok ? ' ok' : ''); }
    function finish(r) { if (r.ok && !r.text) { close(); } else show(r.text, r.ok); }

    if (user) {
      box.appendChild(el('h2', { text: 'حسابي' }));
      box.appendChild(el('p', { text: (user.displayName ? user.displayName + ' · ' : '') + (user.email || '') + '. بياناتك محفوظة ومتزامنة بين أجهزتك.' }));
      var so = el('button', { type: 'button', 'class': 'mha-b alt', text: 'تسجيل الخروج' });
      so.onclick = function () { out().then(close); };
      box.appendChild(so);
      box.appendChild(el('button', { type: 'button', 'class': 'mha-link', text: 'إغلاق' })).onclick = close;
    } else {
      var mode = 'in';
      box.appendChild(el('h2', { text: 'سجّل دخولك' }));
      box.appendChild(el('p', { text: 'اختياري. التطبيق شغال من غير حساب، والحساب بيحفظ بياناتك وبيزامنها بين موبايلك وأي جهاز تاني.' }));
      var g = el('button', { type: 'button', 'class': 'mha-b alt', text: 'المتابعة بحساب جوجل' });
      g.onclick = function () { show(''); google().then(finish); };
      box.appendChild(g);
      if (inApp()) {
        var note = el('p', { text: 'أنت فاتح الصفحة جوه تطبيق (واتساب أو غيره). جوجل ممكن ما تشتغلش هنا. افتح الرابط في متصفح الموبايل (Chrome أو Safari)، أو سجّل بالبريد تحت.' });
        var cp = el('button', { type: 'button', 'class': 'mha-link', text: 'نسخ رابط الصفحة' });
        cp.onclick = function () { var u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { show('اتنسخ الرابط. الصقه في المتصفح.', true); }, function () { show(u, true); }); };
        box.appendChild(note); box.appendChild(cp);
      }
      box.appendChild(el('div', { 'class': 'mha-sep', text: 'أو بالبريد' }));
      var em = el('input', { type: 'email', autocomplete: 'email', inputmode: 'email', placeholder: 'البريد الإلكتروني', 'aria-label': 'البريد الإلكتروني', dir: 'ltr' });
      var pw = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المرور', 'aria-label': 'كلمة المرور', dir: 'ltr' });
      var go = el('button', { type: 'button', 'class': 'mha-b', text: 'دخول' });
      var sw = el('button', { type: 'button', 'class': 'mha-link', text: 'مفيش عندي حساب. إنشاء حساب' });
      var fg = el('button', { type: 'button', 'class': 'mha-link', text: 'نسيت كلمة المرور' });
      go.onclick = function () {
        show('');
        var e = em.value.trim(), p = pw.value;
        if (!e) { show(MSG['auth/invalid-email']); return; }
        (mode === 'in' ? emailIn(e, p) : emailUp(e, p)).then(finish);
      };
      sw.onclick = function () {
        mode = mode === 'in' ? 'up' : 'in';
        go.textContent = mode === 'in' ? 'دخول' : 'إنشاء حساب';
        sw.textContent = mode === 'in' ? 'مفيش عندي حساب. إنشاء حساب' : 'عندي حساب. تسجيل الدخول';
        pw.setAttribute('autocomplete', mode === 'in' ? 'current-password' : 'new-password'); show('');
      };
      fg.onclick = function () {
        var e = em.value.trim();
        if (!e) { show('اكتب بريدك الأول وبعدين اضغط نسيت كلمة المرور.'); return; }
        reset(e).then(function (r) { show(r.text, r.ok); });
      };
      [em, pw, msg, go, sw, fg].forEach(function (n) { box.appendChild(n); });
      var cl = el('button', { type: 'button', 'class': 'mha-link', text: 'إغلاق' }); cl.onclick = close; box.appendChild(cl);
    }
    document.body.appendChild(back);
    var first = box.querySelector('input,button'); if (first) first.focus();
  }

  function mount() {
    css();
    btn = el('button', { type: 'button', 'class': 'mha-btn' + (opts.container ? '' : ' mha-float') });
    btn.addEventListener('click', open);
    (opts.container || document.body).appendChild(btn);
    paintBtn();
  }

  window.MHAuth = {
    init: function (o) {
      opts = o;
      var go = function () { mount(); load(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    },
    save: save,
    onChange: function (fn) { listeners.push(fn); },
    user: function () { return user; },
    open: open,
    signOut: out
  };
})();
