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
    authDomain: 'mostafaheshameg.github.io',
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
    'auth/too-many-requests': 'محاولات كتير. استنى شوية وجرّب تاني.',
    'auth/network-request-failed': 'مفيش اتصال بالإنترنت.',
    'auth/popup-closed-by-user': 'اتقفلت نافذة جوجل قبل ما تكمل.',
    'auth/popup-blocked': 'الموبايل منع نافذة جوجل. جرّب تاني واسمح للنوافذ.',
    'auth/operation-not-allowed': 'الطريقة دي لسه مش متفعّلة.',
    'auth/web-storage-unsupported': 'التخزين مقفول على الجهاز ده. جرّب تفتح الصفحة من تطبيق تاني أو سجّل بالبريد.',
    'auth/unauthorized-domain': 'تسجيل الدخول مش متاح على اللينك ده. افتح التطبيق من لينكه الرسمي.'
  };
  function errText(e) { return (e && MSG[e.code]) || 'حصلت مشكلة. جرّب تاني.'; }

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
    if (!user || !opts) return;
    if (differentAccount()) return;   /* v7: ask first; pull() runs after the answer */
    pull();
  }

  /* ---------- v7: another account's data is on this device ----------
     Shared phones are normal here. When someone signs in with a different account than the last
     one that used this app, ask once what to do with the data already on the device. Nothing is
     ever deleted automatically: "keep" leaves everything and syncs it to this account, "start
     fresh" asks the app to start empty for this account. */
  var ASK_DIFFERENT_ACCOUNT = false;   /* v12: first sign-in takes the account's cloud copy; the sheet stays as a disabled path */
  function differentAccount() {
    try {
      var last = lsGet(lastKey());
      if (!ASK_DIFFERENT_ACCOUNT) { lsSet(lastKey(), user.uid); lsSet(lastNameKey(), userLabel(user)); return false; }
      if (!last || last === user.uid) { lsSet(lastKey(), user.uid); lsSet(lastNameKey(), userLabel(user)); return false; }
      if (lsGet(askKey(user.uid))) { lsSet(lastKey(), user.uid); lsSet(lastNameKey(), userLabel(user)); return false; }
      pendingChoice = true;
      var prev = lsGet(lastNameKey()) || '';
      /* v11: if the sign-in sheet is on screen (success / "check your email"), let it be read first */
      if (sheet) { askPending = { label: prev, uid: user.uid }; return true; }
      askSheet(prev, user.uid);
      return true;
    } catch (e) { return false; }
  }

  /* keys an app keeps its own data under: <appId>.something by convention, plus anything the app
     names in opts.dataKeys for the odd ones (a game storing under its own name, say) */
  function clearAppStorage() {
    var id = (opts && opts.appId) || '';
    var extra = (opts && opts.dataKeys) || [];
    var keep = /^(mhauth|mhx|mhn)\./;
    var pre = id ? new RegExp('^' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.', 'i') : null;
    var drop = [], i, k;
    try {
      for (i = 0; i < localStorage.length; i++) {
        k = localStorage.key(i);
        if (!k || keep.test(k)) continue;
        var hit = false, x;
        for (x = 0; x < extra.length; x++) {
          var e = String(extra[x] || '');
          if (!e) continue;
          if (k === e || k.indexOf(e) === 0) { hit = true; break; }
        }
        if (hit || (pre && pre.test(k))) drop.push(k);
      }
      for (i = 0; i < drop.length; i++) localStorage.removeItem(drop[i]);
    } catch (e) {}
    return drop.length;
  }

  function askSheet(prevLabel, uid) {
    css();
    var back = el('div', { 'class': 'mha-back' });
    var box = el('div', { 'class': 'mha-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'بيانات على الجهاز' });
    back.appendChild(box);
    box.appendChild(el('h2', { text: 'فيه بيانات على الجهاز' }));
    box.appendChild(el('p', { text: prevLabel
      ? ('البيانات اللي على الجهاز دي اتحفظت هنا من حساب ' + prevLabel + '. تحب تعمل إيه؟')
      : 'الجهاز ده كان مستخدم بحساب تاني، وفيه بيانات محفوظة عليه. تحب تعمل إيه؟' }));
    box.appendChild(el('p', { text: 'مفيش حاجة هتتمسح لوحدها — انت اللي بتختار.' }));
    var keep = el('button', { type: 'button', 'class': 'mha-b', text: 'احتفظ بالبيانات هنا' });
    var fresh = el('button', { type: 'button', 'class': 'mha-b alt', text: 'ابدأ نضيف (بياناتي أنا بس)' });
    /* v11: the uid is the one captured when the question opened, never the global `user`,
       which is null until the session settles. */
    var askUid = uid || (user && user.uid) || null;
    function settle(fn) {
      pendingChoice = false;
      if (back.parentNode) back.parentNode.removeChild(back);
      if (!askUid) { flash('الدخول لسه بيتظبط. استنى ثانية واقفل الصفحة وجرّب تدخل تاني.'); return; }
      lsSet(askKey(askUid), '1');
      lsSet(lastKey(), askUid);
      lsSet(lastNameKey(), userLabel(user) || prevLabel || '');
      fn();
    }
    keep.onclick = function () {
      settle(function () { try { push(); } catch (e) {} pull(); });
    };
    fresh.onclick = function () {
      settle(function () {
        /* v8: most apps ignore applyData({}) (they guard on their own shape), so the reliable way
           to really start empty is to drop this app's own local keys and reload. Nothing is
           uploaded for the new account: the cloud copy under the other account is untouched. */
        applying = true;
        try { opts.applyData({}); } catch (e) {} finally { applying = false; }
        var n = clearAppStorage();
        if (n) { try { location.reload(); return; } catch (e) {} }
      });
    };
    box.appendChild(keep);
    box.appendChild(fresh);
    box.appendChild(el('p', { 'class': 'mha-note', text: 'لو اخترت «ابدأ نضيف»، البيانات اللي على الجهاز هتتشال. اللي على حسابك مش هيتأثر.' }));
    document.body.appendChild(back);
  }

  var pendingChoice = false;   /* v7: while the "another account's data" question is open, no push */
  var askPending = null;       /* v11: the question was due while the sign-in sheet was open */
  function lastKey() { return 'mhauth.last.' + (opts && opts.appId); }
  function lastNameKey() { return 'mhauth.lastname.' + (opts && opts.appId); }
  function askKey(uid) { return 'mhauth.ask.' + (opts && opts.appId) + '.' + uid; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function lwKey() { return 'mhauth.lw.' + (opts && opts.appId); }
  /* v12: the stamp remembers who wrote the local data. A stamp written while signed out ("anon"),
     or by another account, does not count as "local is newer" - so the first sign-in on a new
     device pulls the account's copy instead of overwriting it. */
  function localTs() {
    try {
      var v = String(localStorage.getItem(lwKey()) || ''), p = v.split('|');
      if (p.length < 2) return 0;
      if (p[0] === 'anon') return 0;
      if (user && p[0] !== user.uid) return 0;
      return +p[1] || 0;
    } catch (e) { return 0; }
  }
  /* v12: a signed-out edit still belongs to the last account that used this device, so it keeps
     its stamp instead of becoming "anon" (otherwise the next sign-in would drop those edits). */
  function stamp() { try { localStorage.setItem(lwKey(), (user ? user.uid : (lsGet(lastKey()) || 'anon')) + '|' + Date.now()); } catch (e) {} }

  function pull() {
    var id = opts.appId;
    var pullOk = true;
    docRef().get().then(function (snap) {
      var all = snap.exists ? (snap.data().apps || {}) : {};
      var mine = all[id];
      // Never let a late cloud read wipe fresher local writes: apply the cloud
      // copy only when it is newer than the last local save; otherwise upload ours.
      if (mine && mine.data) {
        if ((mine.updatedAt || 0) > localTs()) {
          applying = true;
          try { opts.applyData(mine.data); } finally { applying = false; }
          stamp(); /* v12: the device now holds this account's copy */
        } else {
          push();
        }
      } else {
        var legacy = null;
        try { legacy = opts.legacyData && snap.exists && !localTs() ? opts.legacyData(snap.data()) : null; } catch (e) {}
        if (legacy) {
          applying = true;
          try { opts.applyData(legacy); } finally { applying = false; }
        }
        push();
      }
    }).catch(function () { pullOk = false; softWarn(); /* offline or rules: local data keeps working, say so once */ })
      .then(function () { try { if (opts && opts.onSync) opts.onSync(pullOk); } catch (e) {} });
  }

  var pushTries = 0;
  /* v12: a save that fails twice (offline, rules, doc too big) used to vanish. One short line,
     once per session, tells the user their data is safe on the device. */
  function softWarn() {
    try {
      if (sessionStorage.getItem('mhauth.warn') === '1') return;
      sessionStorage.setItem('mhauth.warn', '1');
    } catch (e) {}
    try {
      var d = document.createElement('div');
      d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;inset-inline:12px;bottom:12px;z-index:2147483000;background:#1f2a2e;color:#fff;font:13px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;padding:10px 14px;border-radius:12px;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.22);opacity:0;transition:opacity .25s';
      d.textContent = 'النت مش مساعد دلوقتي، بياناتك محفوظة على جهازك وهتتزامن لما يرجع';
      document.body.appendChild(d);
      requestAnimationFrame(function () { d.style.opacity = '1'; });
      setTimeout(function () { d.style.opacity = '0'; setTimeout(function () { try { d.remove(); } catch (e) {} }, 300); }, 6000);
    } catch (e) {}
  }

  function push() {
    if (!user || !db || !opts || applying || pendingChoice) return;
    var data;
    try { data = opts.getData(); } catch (e) { return; }
    try { data = JSON.parse(JSON.stringify(data)); } catch (e) {} // strip undefined; Firestore rejects it
    if (data == null) return;
    var patch = { apps: {} };
    patch.apps[opts.appId] = { data: data, updatedAt: Date.now() };
    docRef().set(patch, { merge: true }).then(function () {
      pushTries = 0;
      stamp(); /* v12: uploaded under this account, so later local writes compare correctly */
    }, function () {
      if (pushTries < 1) { pushTries++; setTimeout(push, 2500); return; }   /* one retry */
      pushTries = 0;
      softWarn();   /* once per session, a quiet line: no modal, no technical words */
    });
  }

  function save() {
    stamp();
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
      return auth.signInWithEmailAndPassword(email, pass).then(function (cred) {
        if (cred && cred.user && !cred.user.emailVerified) return { ok: true, needsVerify: true, text: 'دخلت، بس بريدك لسه ما اتأكدش.' };
        return { ok: true };
      }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function emailUp(email, pass) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.createUserWithEmailAndPassword(email, pass).then(function (cred) {
        return cred.user.sendEmailVerification().then(function () {
          return { ok: true, text: 'اتعمل حسابك. بعتنا لينك تأكيد على بريدك؛ افتحه مرة واحدة عشان بريدك يتأكد.' };
        }, function () { return { ok: true, text: 'اتعمل حسابك.' }; });
      }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function reset(email) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.sendPasswordResetEmail(email).then(function () { return { ok: true, text: 'بعتنا لك رابط تغيير كلمة المرور على بريدك.' }; }, function (e) { return { ok: false, text: errText(e) }; });
    });
  }
  function out() { return auth ? auth.signOut() : Promise.resolve(); }


  /* ---------- phone number + PIN (free, no SMS) ---------- */
  var PH = 'https://mh-auth.mostafaheshameg.workers.dev';
  function phCall(path, body) {
    return fetch(PH + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }, function () { return { err: 'net' }; })
      .catch(function () { return { err: 'net' }; });
  }
  function phErr(j) {
    var m = {
      net: 'مفيش اتصال بالإنترنت.', phone: 'رقم الموبايل مش صحيح. اكتبه زي 01012345678.',
      pin: 'الرقم السري لازم يكون ٦ أرقام على الأقل (أرقام بس).', exists: 'الرقم ده مسجّل قبل كده. سجّل دخولك.',
      nouser: 'مفيش حساب بالرقم ده. اعمل حساب جديد.', nf: 'حصلت مشكلة. جرّب تاني.', json: 'حصلت مشكلة. جرّب تاني.'
    };
    if (j && j.err === 'bad') return 'الرقم أو الرقم السري غلط' + (j.left != null ? ' (باقي ' + j.left + ' محاولات).' : '.');
    if (j && j.err === 'locked') return 'محاولات كتير. استنى ' + (j.mins || 15) + ' دقيقة وجرّب تاني.';
    return (j && m[j.err]) || 'حصلت مشكلة. جرّب تاني.';
  }
  function fbWith(j) {
    return ensure().then(function (ok) {
      if (!ok) return { ok: false, text: MSG['auth/network-request-failed'] };
      return auth.signInWithEmailAndPassword(j.email, j.fbpw).then(function () { return { ok: true }; }, function (e) {
        if (e && (e.code === 'auth/user-not-found' || e.code === 'auth/invalid-credential')) {
          return auth.createUserWithEmailAndPassword(j.email, j.fbpw).then(function () { return { ok: true }; }, function (e2) { return { ok: false, text: errText(e2) }; });
        }
        return { ok: false, text: errText(e) };
      });
    });
  }
  function phLogin(phone, pin) {
    return phCall('/login', { phone: phone, pin: pin }).then(function (j) {
      if (!j.ok) return { ok: false, text: phErr(j) };
      return fbWith(j);
    });
  }
  function phSignup(phone, pin) {
    return phCall('/signup', { phone: phone, pin: pin }).then(function (j) {
      if (!j.ok) return { ok: false, text: phErr(j) };
      return fbWith(j).then(function (r) { r.recovery = j.recovery; return r; });
    });
  }
  function phLink(phone, pin) {
    return phCall('/signup', { phone: phone, pin: pin }).then(function (j) {
      if (!j.ok) return { ok: false, text: phErr(j) };
      return ensure().then(function () {
        var cred = firebase.auth.EmailAuthProvider.credential(j.email, j.fbpw);
        return user.linkWithCredential(cred).then(function () { return { ok: true, recovery: j.recovery }; }, function (e) { return { ok: false, text: errText(e) }; });
      });
    });
  }
  function phReset(phone, code, pin) {
    return phCall('/reset', { phone: phone, code: code, pin: pin }).then(function (j) {
      if (!j.ok) return { ok: false, text: phErr(j) };
      return fbWith(j).then(function (r) { r.recovery = j.recovery; return r; });
    });
  }
  function linkGoogle() {
    return ensure().then(function () {
      return user.linkWithPopup(new firebase.auth.GoogleAuthProvider()).then(function () { return { ok: true, text: 'اتربط حساب جوجل. بقى عندك نسخة احتياطية.' }; }, function (e) {
        if (e && e.code === 'auth/credential-already-in-use') return { ok: false, text: 'حساب جوجل ده مرتبط بحساب تاني.' };
        return { ok: false, text: errText(e) };
      });
    });
  }
  function isPhoneUser() { return !!(user && /@phone\.mh$/.test(user.email || '')); }
  /* v11: a human label for whichever account is signed in, safe when the session is still null */
  function userLabel(u) {
    try {
      if (!u) return '';
      if (/@phone\.mh$/.test(u.email || '')) return '+' + u.email.replace('@phone.mh', '');
      return u.email || u.displayName || '';
    } catch (e) { return ''; }
  }
  /* v11: say something went wrong instead of leaving the sheet hanging */
  function flash(text) {
    try {
      css();
      var n = el('div', { 'class': 'mha-flash', role: 'alert', text: text });
      document.body.appendChild(n);
      setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 5000);
    } catch (e) {}
  }
  function hasGoogle() { return !!(user && (user.providerData || []).some(function (p) { return p.providerId === 'google.com'; })); }
  function phoneText() { return user && user.email ? '+' + user.email.replace('@phone.mh', '') : ''; }

  /* ---------- UI ---------- */
  function css() {
    if (document.getElementById('mha-css')) return;
    var st = document.createElement('style'); st.id = 'mha-css';
    st.textContent = [
      '.mha-btn{display:inline-flex;align-items:center;gap:6px;min-height:44px!important;padding:0 14px;border:1px solid rgba(128,128,128,.35);border-radius:999px;background:#fff;color:#1f2a2e;font:600 14px/1 system-ui,Tahoma,Arial,sans-serif;cursor:pointer}',
      '.mha-float{position:fixed;top:8px;left:8px;z-index:9998;max-width:152px;overflow:hidden;padding:0 12px;font-size:12.5px;font-weight:700;min-height:44px!important;height:44px!important;display:inline-flex;align-items:center;gap:5px;opacity:1;background:var(--mha-acc,#fff);color:var(--mha-acc-ink,#1f2a2e);border:1px solid var(--mha-acc-line,rgba(0,0,0,.12));box-shadow:0 1px 2px rgba(0,0,0,.10),0 4px 12px rgba(0,0,0,.06)}',
      '.mha-float:active{transform:scale(.97)}',
      '.mha-float{transition:transform .18s ease,opacity .18s ease}',
      '.mha-float.mha-hide{opacity:0;transform:translateY(-170%);pointer-events:none}',
      '.mha-float svg{flex:0 0 auto;opacity:.8}',
      '.mha-float span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '.mha-back{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}',
      '.mha-sheet{width:100%;max-width:440px;max-height:92vh;overflow:auto;background:#fff;color:#1f2a2e;border-radius:20px 20px 0 0;padding:20px 18px 26px;direction:rtl;font:16px/1.7 system-ui,Tahoma,Arial,sans-serif}',
      '.mha-sheet h2{margin:0 0 4px;font-size:20px}',
      '.mha-sheet p{margin:0 0 12px;color:#5c6a6f;font-size:14px}',
      '.mha-sheet input{box-sizing:border-box;width:100%;min-height:46px;margin:0 0 10px;padding:0 12px;border:1px solid #c9d0d2;border-radius:12px;font:inherit;background:#fff;color:#1f2a2e}',
      '.mha-b{box-sizing:border-box;width:100%;min-height:46px;margin:0 0 10px;border:0;border-radius:12px;font:700 16px system-ui,Tahoma,Arial,sans-serif;cursor:pointer;background:#0f766e;color:#fff}',
      '.mha-b.alt{background:#fff;color:#1f2a2e;border:1px solid #c9d0d2}',
      '.mha-link{display:block;background:none;border:0;color:#0f766e;font:600 14px system-ui,Tahoma,Arial,sans-serif;cursor:pointer;padding:6px 0;min-height:36px}',
      '.mha-msg{min-height:22px;margin:0 0 8px;font-size:14px;color:#b42318}.mha-msg.ok{color:#0f766e}',
      '.mha-note{margin:6px 0 0;font-size:12.5px;line-height:1.6;color:#6b7a7f}',
      '.mha-sep{display:flex;align-items:center;gap:10px;margin:6px 0 12px;color:#8a979b;font-size:13px}.mha-sep:before,.mha-sep:after{content:"";flex:1;height:1px;background:#d9dfe0}',
      '.mha-flash{position:fixed;left:12px;right:12px;bottom:16px;z-index:10001;margin:0 auto;max-width:420px;background:#b42318;color:#fff;border-radius:12px;padding:12px 14px;font:600 14px/1.6 system-ui,Tahoma,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);text-align:center}',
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
  /* v10: a pane that is not showing must be out of the tab order and the accessibility tree,
     not just hidden with CSS — otherwise Tab / screen readers land on a dead submit button. */
  function setPane(box, on) {
    if (!box) return;
    if (on) { box.removeAttribute('hidden'); box.removeAttribute('aria-hidden'); box.style.display = ''; }
    else { box.setAttribute('hidden', ''); box.setAttribute('aria-hidden', 'true'); box.style.display = 'none'; }
    var f = box.querySelectorAll('input,button,select,textarea,a[href]');
    for (var i = 0; i < f.length; i++) {
      if (on) { f[i].removeAttribute('disabled'); f[i].removeAttribute('tabindex'); }
      else { f[i].setAttribute('disabled', ''); f[i].setAttribute('tabindex', '-1'); }
    }
  }
  function paintBtn() {
    if (!btn) return;
    var lbl = user ? (isPhoneUser() ? phoneText() : (user.displayName || user.email || 'حسابي').split(' ')[0]) : 'تسجيل الدخول';
    btn.setAttribute('dir', isPhoneUser() ? 'ltr' : 'rtl');
    if (/@/.test(lbl)) btn.setAttribute('data-noar', ''); else btn.removeAttribute('data-noar');
    btn.setAttribute('aria-label', user ? 'حسابي' : 'تسجيل الدخول');
    if (opts.container) { btn.textContent = lbl; return; }
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="3.4"></circle><path d="M4.6 20c0-4 3.3-6.3 7.4-6.3S19.4 16 19.4 20"></path></svg><span></span>';
    btn.querySelector('span').textContent = lbl;
  }
  function close() {
    if (sheet) { sheet.remove(); sheet = null; }
    if (askPending) { var a = askPending; askPending = null; setTimeout(function () { askSheet(a.label, a.uid); }, 150); }
  }
  function open() {
    css();
    if (sheet) return;   /* v5: keep the open sheet as-is instead of resetting it */
    close();
    var msg = el('p', { 'class': 'mha-msg', role: 'status' });
    var back = el('div', { 'class': 'mha-back' });
    var box = el('div', { 'class': 'mha-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'الحساب' });
    back.appendChild(box); sheet = back;
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    function show(t, ok) { msg.textContent = t || ''; msg.className = 'mha-msg' + (ok ? ' ok' : ''); }
    function finish(r) { if (r.ok && !r.text) { close(); } else show(r.text, r.ok); }
    function verifyScreen(mail) {   /* v6: clear "confirm your email" screen with a resend */
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(el('h2', { text: 'أكد بريدك' }));
      box.appendChild(el('p', { text: 'بعتناه على بريدك. التأكيد مش شرط للمزامنة، بياناتك بتتزامن عادي من غيره. الفايدة إنه يخليك تقدر ترجّع حسابك لو احتجت.' }));
      box.appendChild(el('p', { 'data-noar': '', text: mail, dir: 'ltr', style: 'font-weight:700;color:#0f766e;word-break:break-all' }));
      var vmsg = el('p', { 'class': 'mha-msg', role: 'status' });
      var re = el('button', { type: 'button', 'class': 'mha-b alt', text: 'ابعت لينك التأكيد تاني' });
      re.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        re.disabled = true;
        var u = auth && auth.currentUser;
        if (!u) { vmsg.className = 'mha-msg'; vmsg.textContent = 'سجّل دخولك تاني عشان نبعت اللينك.'; re.disabled = false; return; }
        u.sendEmailVerification().then(function () {
          vmsg.className = 'mha-msg ok';
          vmsg.textContent = 'بعتناه تاني. بص في بريدك (وكمان الـSpam).';
          re.disabled = false;
        }, function (e2) {
          vmsg.className = 'mha-msg';
          vmsg.textContent = errText(e2);
          re.disabled = false;
        });
      };
      box.appendChild(re);
      var okb = el('button', { type: 'button', 'class': 'mha-b', text: 'تمام' });
      okb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); close(); };
      box.appendChild(okb);
      box.appendChild(vmsg);
    }
    function done(head, text, mail) {   /* v5: clear success screen instead of leaving the login form up */
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(el('h2', { text: head }));
      var p = el('p', { text: text });
      box.appendChild(p);
      if (mail) box.appendChild(el('p', { 'data-noar': '', text: mail, dir: 'ltr', style: 'font-weight:700;color:#0f766e;word-break:break-all' }));
      var okb = el('button', { type: 'button', 'class': 'mha-b', text: 'تمام' });
      okb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); close(); };
      box.appendChild(okb);
    }

    if (user) {
      box.appendChild(el('h2', { text: 'حسابي' }));
      var accId = isPhoneUser() ? phoneText() : (user.email || '');
      var accP = el('p', {});
      if (user.displayName) accP.appendChild(document.createTextNode(user.displayName + ' · '));
      if (accId) accP.appendChild(el('span', { 'data-noar': '', dir: 'ltr', text: accId }));
      accP.appendChild(document.createTextNode('. بياناتك محفوظة ومتزامنة بين أجهزتك.'));
      box.appendChild(accP);
      box.appendChild(msg);
      if (!hasGoogle()) {
        if (isPhoneUser()) box.appendChild(el('p', { text: 'مفيش استرجاع تلقائي لحساب الموبايل. اربط جوجل كنسخة احتياطية عشان لو نسيت الرقم السري وضاع كود الاسترداد.' }));
        var lg = el('button', { type: 'button', 'class': 'mha-b alt', text: 'ربط حساب جوجل (نسخة احتياطية)' });
        lg.onclick = function () { show(''); linkGoogle().then(function (r) { show(r.text, r.ok); if (r.ok) open(); }); };
        box.appendChild(lg);
      }
      if (!isPhoneUser()) {
        var ap = el('button', { type: 'button', 'class': 'mha-b alt', text: 'إضافة رقم موبايل ورقم سري للدخول السريع' });
        ap.onclick = function () { phoneAddView(box, show, close); };
        box.appendChild(ap);
      }
      if (window.MHAdmin && MHAdmin.isAdmin && MHAdmin.isAdmin()) {
        var adm = el('button', { type: 'button', 'class': 'mha-b alt', text: 'لوحة الأدمن' });
        adm.onclick = function () { close(); MHAdmin.open(); };
        box.appendChild(adm);
      }
      var so = el('button', { type: 'button', 'class': 'mha-b alt', text: 'تسجيل الخروج' });
      so.onclick = function () { out().then(close); };
      box.appendChild(so);
      box.appendChild(el('button', { type: 'button', 'class': 'mha-link', text: 'إغلاق' })).onclick = close;
    } else {
      var mode = 'in';
      box.appendChild(el('h2', { text: 'سجّل دخولك' }));
      box.appendChild(el('p', { text: window.MHAUTH_MSG || (window.MHAUTH_REQUIRED ? 'الدخول مطلوب لاستخدام التطبيق، وحسابك بيحفظ بياناتك وبيزامنها بين موبايلك وأي جهاز تاني.' : 'اختياري. التطبيق شغال من غير حساب، والحساب بيحفظ بياناتك وبيزامنها بين موبايلك وأي جهاز تاني.') }));
      var g = el('button', { type: 'button', 'class': 'mha-b', text: 'المتابعة بحساب جوجل', style: 'font-weight:800;font-size:16px' });
      g.onclick = function () { show(''); google().then(finish); };
      box.appendChild(g);
      if (inApp()) {
        var note = el('p', { text: 'أنت فاتح الصفحة جوه تطبيق (زي واتساب). جوجل مش هيشتغل هنا. افتح الرابط في Chrome أو Safari، أو سجّل بالبريد تحت.' });
        var cp = el('button', { type: 'button', 'class': 'mha-link', text: 'نسخ رابط الصفحة' });
        cp.onclick = function () { var u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { show('اتنسخ الرابط. الصقه في Chrome أو Safari.', true); }, function () { show(u, true); }); };
        box.appendChild(note); box.appendChild(cp);
      }
      box.appendChild(el('div', { 'class': 'mha-sep', text: 'أو' }));
      var tabs = el('div', { style: 'display:flex;gap:8px;margin:0 0 10px' });
      var tEm = el('button', { type: 'button', 'class': 'mha-b alt', text: 'البريد الإلكتروني', style: 'margin:0' });
      var tPh = el('button', { type: 'button', 'class': 'mha-b alt', text: 'رقم الموبايل', style: 'margin:0' });
      tabs.appendChild(tEm); tabs.appendChild(tPh); box.appendChild(tabs);
      var emBox = el('div'), phBox = el('div', { style: 'display:none', hidden: '', 'aria-hidden': 'true' });
      phoneForm(phBox, show, finish, close, box);
      setPane(phBox, false);
      tPh.onclick = function () { setPane(phBox, true); setPane(emBox, false); tPh.className = 'mha-b'; tEm.className = 'mha-b alt'; show(''); };
      tEm.onclick = function () { setPane(phBox, false); setPane(emBox, true); tEm.className = 'mha-b'; tPh.className = 'mha-b alt'; show(''); };
      box.appendChild(phBox); box.appendChild(emBox);
      var em = el('input', { type: 'email', autocomplete: 'email', inputmode: 'email', placeholder: 'البريد الإلكتروني', 'aria-label': 'البريد الإلكتروني', dir: 'ltr' });
      var pw = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المرور', 'aria-label': 'كلمة المرور', dir: 'ltr' });
      var go = el('button', { type: 'button', 'class': 'mha-b', text: 'دخول' });
      var sw = el('button', { type: 'button', 'class': 'mha-link', text: 'مفيش عندي حساب. إنشاء حساب' });
      var fg = el('button', { type: 'button', 'class': 'mha-link', text: 'نسيت كلمة المرور' });
      go.onclick = function () {
        show('');
        var e = em.value.trim(), p = pw.value;
        if (!e) { show(MSG['auth/invalid-email']); return; }
        var up = (mode === 'up');
        (up ? emailUp(e, p) : emailIn(e, p)).then(function (r) {
          if (!r || !r.ok) { finish(r); return; }
          if (up) { done('اتعمل حسابك', r.text || 'اتعمل حسابك.', e); return; }
          if (r.needsVerify) { verifyScreen(e); return; }
          close();   /* v6: a clean login closes the sheet; the account button shows the account */
        });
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
      [em, pw, go, sw, fg].forEach(function (n) { emBox.appendChild(n); });
      box.appendChild(msg);
      var cl = el('button', { type: 'button', 'class': 'mha-link', text: 'إغلاق' }); cl.onclick = close; box.appendChild(cl);
    }
    document.body.appendChild(back);
    var first = box.querySelector('input,button'); if (first) first.focus();
  }


  /* phone UI pieces */
  var NOTICE = 'مفيش استرجاع تلقائي للرقم السري. هتاخد كود استرداد من ٨ أرقام مرة واحدة، احفظه كويس. لو ضاع الكود ونسيت الرقم السري، الحساب مش هيترجع. الأفضل تربط جوجل كنسخة احتياطية.';
  function phInputs() {
    var ph = el('input', { type: 'tel', autocomplete: 'tel', inputmode: 'tel', placeholder: 'رقم الموبايل (01012345678)', 'aria-label': 'رقم الموبايل', dir: 'ltr' });
    var pin = el('input', { type: 'password', autocomplete: 'current-password', inputmode: 'numeric', maxlength: '12', placeholder: 'الرقم السري (٦ أرقام على الأقل)', 'aria-label': 'الرقم السري', dir: 'ltr' });
    return [ph, pin];
  }
  function recoveryView(box, code, close, msgNode) {
    box.innerHTML = '';
    box.appendChild(el('h2', { text: 'كود الاسترداد بتاعك' }));
    box.appendChild(el('p', { text: 'ده الكود الوحيد اللي يرجّع حسابك لو نسيت الرقم السري. بيظهر مرة واحدة بس. اكتبه أو صوّر الشاشة واحفظه في مكان آمن.' }));
    box.appendChild(el('div', { 'data-noar': '', dir: 'ltr', style: 'font:800 32px/1.4 ui-monospace,Menlo,monospace;letter-spacing:6px;text-align:center;background:#f1f5f5;color:#1f2a2e;border-radius:12px;padding:12px;margin:0 0 10px', text: code.replace(/(\d{4})(\d{4})/, '$1 $2') }));
    var m = el('p', { 'class': 'mha-msg', role: 'status' }); 
    var cp = el('button', { type: 'button', 'class': 'mha-b alt', text: 'نسخ الكود' });
    cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function () { m.textContent = 'اتنسخ الكود.'; m.className = 'mha-msg ok'; }, function () { m.textContent = 'انسخه بإيدك من الشاشة.'; m.className = 'mha-msg'; }); };
    var lab = el('label', { style: 'display:flex;gap:8px;align-items:center;margin:0 0 10px;font-size:14px' });
    var chk = el('input', { type: 'checkbox', style: 'width:22px;min-height:22px;margin:0' });
    lab.appendChild(chk); lab.appendChild(el('span', { text: 'حفظت الكود في مكان آمن' }));
    var done = el('button', { type: 'button', 'class': 'mha-b', text: 'تم' });
    done.onclick = function () { if (!chk.checked) { m.textContent = 'علّم إنك حفظت الكود الأول.'; m.className = 'mha-msg'; return; } close(); };
    box.appendChild(cp); box.appendChild(lab); box.appendChild(m); box.appendChild(done);
    if (user && !hasGoogle()) {
      box.appendChild(el('p', { text: NOTICE }));
      var lg = el('button', { type: 'button', 'class': 'mha-b alt', text: 'ربط حساب جوجل (نسخة احتياطية)' });
      lg.onclick = function () { linkGoogle().then(function (r) { m.textContent = r.text; m.className = 'mha-msg' + (r.ok ? ' ok' : ''); }); };
      box.appendChild(lg);
    }
  }
  function phoneForm(wrap, show, finish, close, box) {
    var mode = 'in';
    var f = phInputs(), ph = f[0], pin = f[1];
    var note = el('p', { text: 'سجّل بسرعة برقم موبايلك ورقم سري. من غير رسايل ومن غير تكلفة.' });
    var go = el('button', { type: 'button', 'class': 'mha-b', text: 'دخول' });
    var sw = el('button', { type: 'button', 'class': 'mha-link', text: 'مفيش عندي حساب. إنشاء حساب' });
    var fg = el('button', { type: 'button', 'class': 'mha-link', text: 'نسيت الرقم السري (عندي كود الاسترداد)' });
    var warn = el('p', { style: 'display:none;font-size:13px', text: NOTICE });
    go.onclick = function () {
      show(''); var p = ph.value, n = pin.value;
      go.disabled = true;
      var run = mode === 'in' ? phLogin(p, n) : phSignup(p, n);
      run.then(function (r) {
        go.disabled = false;
        if (r.ok && r.recovery) { recoveryView(box, r.recovery, close); return; }
        finish(r);
      });
    };
    sw.onclick = function () {
      mode = mode === 'in' ? 'up' : 'in';
      go.textContent = mode === 'in' ? 'دخول' : 'إنشاء حساب';
      sw.textContent = mode === 'in' ? 'مفيش عندي حساب. إنشاء حساب' : 'عندي حساب. تسجيل الدخول';
      warn.style.display = mode === 'up' ? '' : 'none';
      pin.setAttribute('autocomplete', mode === 'in' ? 'current-password' : 'new-password'); show('');
    };
    fg.onclick = function () { phoneResetView(box, show, close, ph.value); };
    [note, ph, pin, warn, go, sw, fg].forEach(function (n) { wrap.appendChild(n); });
  }
  function phoneResetView(box, show, close, phone) {
    box.innerHTML = '';
    var msg = el('p', { 'class': 'mha-msg', role: 'status' });
    var sh = function (t, ok) { msg.textContent = t || ''; msg.className = 'mha-msg' + (ok ? ' ok' : ''); };
    box.appendChild(el('h2', { text: 'استرجاع الحساب' }));
    box.appendChild(el('p', { text: 'اكتب رقمك وكود الاسترداد (٨ أرقام) واختار رقم سري جديد. هتاخد كود استرداد جديد بعدها.' }));
    var ph = el('input', { type: 'tel', inputmode: 'tel', placeholder: 'رقم الموبايل', dir: 'ltr', 'aria-label': 'رقم الموبايل' }); ph.value = phone || '';
    var code = el('input', { type: 'text', inputmode: 'numeric', maxlength: '9', placeholder: 'كود الاسترداد (٨ أرقام)', dir: 'ltr', 'aria-label': 'كود الاسترداد', autocomplete: 'off' });
    var pin = el('input', { type: 'password', autocomplete: 'new-password', inputmode: 'numeric', maxlength: '12', placeholder: 'الرقم السري الجديد (٦ أرقام على الأقل)', dir: 'ltr', 'aria-label': 'الرقم السري الجديد' });
    var go = el('button', { type: 'button', 'class': 'mha-b', text: 'تغيير الرقم السري' });
    var bk = el('button', { type: 'button', 'class': 'mha-link', text: 'رجوع' }); bk.onclick = function () { open(); };
    go.onclick = function () {
      sh(''); go.disabled = true;
      phReset(ph.value, code.value, pin.value).then(function (r) { go.disabled = false; if (r.ok) recoveryView(box, r.recovery, close); else sh(r.text); });
    };
    [ph, code, pin, msg, go, bk].forEach(function (n) { box.appendChild(n); });
  }
  function phoneAddView(box, show, close) {
    box.innerHTML = '';
    var msg = el('p', { 'class': 'mha-msg', role: 'status' });
    var sh = function (t) { msg.textContent = t || ''; msg.className = 'mha-msg'; };
    box.appendChild(el('h2', { text: 'إضافة رقم موبايل' }));
    box.appendChild(el('p', { text: 'تقدر تدخل بعدها برقمك والرقم السري على نفس الحساب. ' + NOTICE }));
    var f = phInputs(); f[1].setAttribute('autocomplete', 'new-password');
    var go = el('button', { type: 'button', 'class': 'mha-b', text: 'إضافة' });
    var bk = el('button', { type: 'button', 'class': 'mha-link', text: 'رجوع' }); bk.onclick = function () { open(); };
    go.onclick = function () {
      sh(''); go.disabled = true;
      phLink(f[0].value, f[1].value).then(function (r) { go.disabled = false; if (r.ok) recoveryView(box, r.recovery, close); else sh(r.text); });
    };
    [f[0], f[1], msg, go, bk].forEach(function (n) { box.appendChild(n); });
  }

  function mount() {
    css();
    btn = el('button', { type: 'button', 'class': 'mha-btn' + (opts.container ? '' : ' mha-float') });
    btn.addEventListener('click', open);
    (opts.container || document.body).appendChild(btn);
    paintBtn();
    floatGuard();
  }

  /* floating button: slide away while scrolling, and keep the page bottom clear */
  function floatGuard() {
    var hid = false, last = 0;
    function show(v) { if (!btn) return; if (v) btn.classList.add('mha-hide'); else btn.classList.remove('mha-hide'); hid = v; }
    window.addEventListener('scroll', function () {
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (y < 44) { if (hid) show(false); }
      else if (y > last + 4) { if (!hid) show(true); }
      else if (y < last - 4) { if (hid) show(false); }
      last = y;
    }, { passive: true });
    [700, 2000].forEach(function (t) { setTimeout(bottomGuard, t); });
  }

  /* keep the page end clear of bottom-docked floating buttons */
  function bottomGuard() {
    try {
      var need = 0, vh = window.innerHeight, all = document.body.getElementsByTagName('*');
      for (var i = 0; i < all.length; i++) {
        var n = all[i];
        if (n === btn || n.id === 'mha-css' || n.classList.contains('mha-back')) continue;
        if (/toast|sheet|scrim|modal|back|mha-/i.test(n.className || '')) continue;
        var cs = getComputedStyle(n);
        if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
        var r = n.getBoundingClientRect();
        if (r.width < 24 || r.height < 24 || r.height > 140) continue;
        if (r.top > vh / 2) need = Math.max(need, r.height);
      }
      if (need) {
        var cur = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
        if (cur < need + 12) document.body.style.paddingBottom = (need + 12) + 'px';
      }
    } catch (e) {}
  }

  window.MHAuth = {
    init: function (o) {
      opts = o;
      var go = function () { mount(); load(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    },
    save: save,
    sync: function () { if (user && db) { pull(); return true; } return false; },
    onChange: function (fn) { listeners.push(fn); },
    user: function () { return user; },
    open: open,
    signOut: out
  };
})();
