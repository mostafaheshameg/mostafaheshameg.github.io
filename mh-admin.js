/* Shared admin tools + announcements for Mostafa Hesham's apps.
   Works on top of auth.js (same Firebase app). Include AFTER auth.js:
     <script src="https://mostafaheshameg.github.io/mh-admin.js"></script>
     MHAdmin.init({ appId: 'domino' });
   - Shows a floating ⚙ panel ONLY when the signed-in user is the admin.
   - Every app (signed in or out) checks meta/announcement and shows it once.
   - Signed-in users flagged banned see a blocking notice.
   Admin powers: list users, view per-app data, set a numeric field (absolute,
   stamped _adminAt so apps accept decreases over their local max-merge),
   ban/unban, publish an announcement. Enforcement lives in Firestore rules;
   this file only does what the rules already allow. */
(function () {
  'use strict';
  if (window.MHAdmin) return;
  var ADMIN_EMAIL = 'mostafaheshameg@gmail.com';
  var opts = null, ready = false, panel = null, btn = null;

  function fb() { return (window.firebase && firebase.apps.length) ? firebase.app() : null; }
  function db() { var a = fb(); return a ? firebase.firestore(a) : null; }
  function auth() { var a = fb(); return a ? firebase.auth(a) : null; }
  function me() { var a = auth(); return a ? a.currentUser : null; }
  function isAdmin() { var u = me(); return !!(u && u.email === ADMIN_EMAIL); }

  /* ---------- announcements (every visitor) ---------- */
  function checkAnnouncement() {
    var d = db(); if (!d) return;
    d.collection('meta').doc('announcement').get().then(function (s) {
      if (!s.exists) return;
      var a = s.data() || {};
      if (!a.text || !a.at) return;
      var seen = 0;
      try { seen = +(localStorage.getItem('mh_ann_seen') || 0); } catch (e) {}
      if (a.at <= seen) return;
      showBar(a.text, a.at);
    }).catch(function () {});
  }
  function showBar(text, at) {
    if (document.getElementById('mh-ann')) return;
    var bar = document.createElement('div');
    bar.id = 'mh-ann';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff8e1;color:#4e3700;border-bottom:1px solid #e0c97f;padding:10px 38px 10px 12px;font-size:14px;line-height:1.6;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.08)';
    bar.textContent = text;
    var x = document.createElement('button');
    x.textContent = '×';
    x.setAttribute('aria-label', 'إغلاق');
    x.style.cssText = 'position:absolute;top:4px;left:8px;background:none;border:0;font-size:20px;cursor:pointer;color:#8a6d1f';
    x.onclick = function () {
      try { localStorage.setItem('mh_ann_seen', String(at)); } catch (e) {}
      bar.remove();
    };
    bar.appendChild(x);
    document.body.appendChild(bar);
  }

  /* ---------- ban notice (signed-in users) ---------- */
  function checkBan() {
    var u = me(), d = db(); if (!u || !d) return;
    d.collection('users').doc(u.uid).get().then(function (s) {
      if (s.exists && s.data() && s.data().banned) showBan();
    }).catch(function () {});
  }
  function showBan() {
    if (document.getElementById('mh-ban')) return;
    var o = document.createElement('div');
    o.id = 'mh-ban';
    o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px';
    o.innerHTML = '<div style="background:#fff;border-radius:14px;padding:24px;max-width:340px;text-align:center;font-size:15px;line-height:1.8;color:#333">تم إيقاف هذا الحساب.<br><span style="color:#888;font-size:13px">لو تعتقد إن ده خطأ، تواصل مع صاحب التطبيق.</span></div>';
    document.body.appendChild(o);
  }

  /* ---------- admin operations ---------- */
  function listUsers() {
    return db().collection('users').get().then(function (q) {
      var out = [];
      q.forEach(function (doc) {
        var v = doc.data() || {};
        out.push({ uid: doc.id, banned: !!v.banned, apps: v.apps || {} });
      });
      return out;
    });
  }
  function setField(uid, appId, field, value) {
    var ref = db().collection('users').doc(uid);
    return ref.get().then(function (s) {
      var all = s.exists ? (s.data().apps || {}) : {};
      var entry = all[appId] && all[appId].data ? all[appId].data : {};
      entry[field] = value;
      entry._adminAt = Date.now();
      var patch = { apps: {} };
      patch.apps[appId] = { data: entry, updatedAt: Date.now() };
      return ref.set(patch, { merge: true });
    });
  }
  function setBanned(uid, flag) {
    return db().collection('users').doc(uid).set({ banned: !!flag }, { merge: true });
  }
  function publishAnnouncement(text) {
    return db().collection('meta').doc('announcement').set({ text: text, at: Date.now() });
  }

  /* ---------- admin panel UI ---------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function paintBtn() {
    return; /* gear removed: the admin panel opens from the account dialog */
    if (btn) { btn.style.display = isAdmin() ? '' : 'none'; return; }
    btn = document.createElement('button');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-.15em"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>';
    btn.title = 'لوحة الأدمن';
    btn.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:99998;width:34px;height:34px;border-radius:50%;border:0;background:#37474f;color:#fff;font-size:16px;opacity:.55;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);display:' + (isAdmin() ? '' : 'none');
    btn.onclick = openPanel;
    document.body.appendChild(btn);
  }
  function openPanel() {
    if (panel) { panel.remove(); panel = null; return; }
    panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center';
    panel.innerHTML =
      '<div style="background:#fff;width:100%;max-width:480px;max-height:86vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px;font-size:14px;color:#222" dir="rtl">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">لوحة الأدمن</b><button id="mha-x" style="border:0;background:none;font-size:22px;cursor:pointer">×</button></div>' +
      '<div id="mha-msg" style="min-height:20px;color:#2e7d32;font-size:13px;margin:4px 0"></div>' +
      '<div style="margin:10px 0"><b>إعلان لكل الزوار</b><div style="display:flex;gap:6px;margin-top:4px"><input id="mha-ann" placeholder="نص الإعلان…" style="flex:1;padding:8px;border:1px solid #ccc;border-radius:8px"><button id="mha-annb" style="padding:8px 14px;border:0;border-radius:8px;background:#37474f;color:#fff;cursor:pointer">نشر</button></div></div>' +
      '<div style="margin:10px 0"><b>المستخدمون</b><div id="mha-users" style="margin-top:6px">جاري التحميل…</div></div>' +
      '</div>';
    document.body.appendChild(panel);
    panel.querySelector('#mha-x').onclick = function () { panel.remove(); panel = null; };
    panel.addEventListener('click', function (e) { if (e.target === panel) { panel.remove(); panel = null; } });
    panel.querySelector('#mha-annb').onclick = function () {
      var t = panel.querySelector('#mha-ann').value.trim();
      if (!t) return;
      publishAnnouncement(t).then(function () { msg('تم نشر الإعلان ✓'); panel.querySelector('#mha-ann').value = ''; })
        .catch(function () { msg('فشل النشر — راجع الصلاحيات', true); });
    };
    renderUsers();
  }
  function msg(t, bad) {
    var m = panel && panel.querySelector('#mha-msg');
    if (m) { m.textContent = t; m.style.color = bad ? '#c62828' : '#2e7d32'; }
  }
  function renderUsers() {
    var box = panel.querySelector('#mha-users');
    if (!db()) { box.textContent = 'الاتصال لسه مجهز. اقفل اللوحة وافتحها تاني بعد ثانيتين.'; return; }
    var done = false;
    var tm = setTimeout(function () { if (!done) box.textContent = 'التحميل اتأخر. اتأكد من النت وافتح اللوحة تاني.'; }, 12000);
    var lp; try { lp = listUsers(); } catch (e) { clearTimeout(tm); box.textContent = 'مش قادر أقرأ المستخدمين.'; return; }
    lp.then(function (r) { done = true; clearTimeout(tm); return r; }, function (e) { done = true; clearTimeout(tm); throw e; }).then(function (users) {
      if (!users.length) { box.textContent = 'مفيش مستخدمين مسجلين لسه.'; return; }
      box.innerHTML = '';
      users.forEach(function (u) {
        var row = document.createElement('div');
        row.style.cssText = 'border:1px solid #e0e0e0;border-radius:10px;padding:8px;margin:6px 0';
        var apps = Object.keys(u.apps).join('، ') || '—';
        row.innerHTML = '<div style="font-size:12px;color:#666;direction:ltr;text-align:left">' + esc(u.uid.slice(0, 14)) + '…' + (u.banned ? ' <b style="color:#c62828">محظور</b>' : '') + '</div>' +
          '<div style="font-size:13px;margin:2px 0">التطبيقات: ' + esc(apps) + '</div>';
        var acts = document.createElement('div');
        acts.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px';
        acts.innerHTML =
          '<button data-a="view" style="padding:5px 10px;border:1px solid #bbb;border-radius:7px;background:#fff;cursor:pointer">عرض البيانات</button>' +
          '<button data-a="coins" style="padding:5px 10px;border:1px solid #bbb;border-radius:7px;background:#fff;cursor:pointer">تعديل رصيد</button>' +
          '<button data-a="ban" style="padding:5px 10px;border:1px solid ' + (u.banned ? '#2e7d32' : '#c62828') + ';color:' + (u.banned ? '#2e7d32' : '#c62828') + ';border-radius:7px;background:#fff;cursor:pointer">' + (u.banned ? 'رفع الحظر' : 'حظر') + '</button>';
        acts.onclick = function (e) {
          var a = e.target && e.target.getAttribute('data-a');
          if (a === 'view') viewData(row, u);
          else if (a === 'coins') adjustForm(row, u);
          else if (a === 'ban') {
            setBanned(u.uid, !u.banned).then(function () { msg(u.banned ? 'تم رفع الحظر ✓' : 'تم الحظر ✓'); renderUsers(); })
              .catch(function () { msg('فشل — راجع الصلاحيات', true); });
          }
        };
        row.appendChild(acts);
        box.appendChild(row);
      });
    }).catch(function () { box.textContent = 'مش قادر أقرأ المستخدمين (صلاحيات؟).'; });
  }
  function viewData(row, u) {
    var old = row.querySelector('.mha-detail');
    if (old) { old.remove(); return; }
    var d = document.createElement('pre');
    d.className = 'mha-detail';
    d.style.cssText = 'direction:ltr;text-align:left;background:#f5f5f5;border-radius:8px;padding:8px;font-size:11px;max-height:180px;overflow:auto;margin-top:6px';
    var out = {};
    Object.keys(u.apps).forEach(function (k) { out[k] = u.apps[k].data; });
    d.textContent = JSON.stringify(out, null, 1);
    row.appendChild(d);
  }
  function adjustForm(row, u) {
    var old = row.querySelector('.mha-detail');
    if (old) { old.remove(); return; }
    var f = document.createElement('div');
    f.className = 'mha-detail';
    f.style.cssText = 'display:flex;gap:6px;margin-top:6px;flex-wrap:wrap';
    var appOpts = Object.keys(u.apps).map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('');
    f.innerHTML =
      '<select id="mha-app" style="padding:6px;border:1px solid #ccc;border-radius:7px">' + appOpts + '</select>' +
      '<input id="mha-field" placeholder="الحقل (مثال coins)" value="coins" style="width:110px;padding:6px;border:1px solid #ccc;border-radius:7px">' +
      '<input id="mha-val" type="number" placeholder="القيمة الجديدة" style="width:100px;padding:6px;border:1px solid #ccc;border-radius:7px">' +
      '<button id="mha-set" style="padding:6px 12px;border:0;border-radius:7px;background:#37474f;color:#fff;cursor:pointer">تعيين</button>';
    f.querySelector('#mha-set').onclick = function () {
      var app = f.querySelector('#mha-app').value;
      var field = f.querySelector('#mha-field').value.trim();
      var val = parseFloat(f.querySelector('#mha-val').value);
      if (!app || !field || isNaN(val)) { msg('كمّل الحقول صح', true); return; }
      setField(u.uid, app, field, val).then(function () { msg('تم التعيين ✓ (هيتطبق عند المستخدم عند أول مزامنة)'); })
        .catch(function () { msg('فشل — راجع الصلاحيات', true); });
    };
    row.appendChild(f);
  }

  /* ---------- init ---------- */
  function init(o) {
    opts = o || {};
    if (ready) return; ready = true;
    // Wait for auth.js to have firebase loaded, then wire up.
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (fb()) {
        clearInterval(iv);
        checkAnnouncement();
        checkBan();
        auth().onAuthStateChanged(function () { paintBtn(); checkBan(); });
        paintBtn();
      } else if (tries > 40) { clearInterval(iv); }
    }, 500);
  }

  window.MHAdmin = {
    init: init,
    isAdmin: isAdmin,
    open: openPanel,
    listUsers: listUsers,
    setField: setField,
    setBanned: setBanned,
    publishAnnouncement: publishAnnouncement
  };
})();
