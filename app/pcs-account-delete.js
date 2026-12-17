/* PCS rider: Delete account inside the App Store app (Apple guideline 5.1.1(v)). v2.0m-ca r2, Nov 17 2026.
   Load BEFORE app.js. app.js shows a "Delete account" button (id delete-account) next to Log out for riders ONLY in the
   App Store app (the website rider home is unchanged) and sets window.__pcsRiderHooks = { email(), hasActiveRide(), isDemo(), afterDelete() }.
   Flow: Delete account -> sheet that says what happens and what PCS keeps -> type DELETE -> "Delete my account".
   1. Blocked while a ride is in progress (finish or cancel it first).
   2. Real riders: POST pcs-pay /rider/delete { email, rides: [{rideCode, riderKey}] }. The Worker only RECORDS the request
      (with the rides this phone can prove it booked, so PCS can check it is really the rider). Nothing is removed on the
      server automatically: PCS reviews the request and handles it within 30 days.
   3. After the request is recorded, everything this app saved on the phone is erased and the rider is logged out.
   Demo account: nothing is on the server, so only step 3 runs. */
(function (w) {
  "use strict";
  var WORKER = "https://pcs-pay.pcsrides.workers.dev";
  var KEY_PREFIX = "pcs-rider-key-";
  /* rider-side keys only: the web rider and driver apps share one origin, so the web build never clears driver keys */
  var RIDER_PREFIXES = ["pcs-rider-", "pcs-beta-ride", "pcs-beta-ack", "pcs-follow-", "pcs-q-owner-", "pcs-tip-v66-", "pcs-meter-tip-",
    "pcs-meter-v1-", "pcs-meter-last-", "pcs-fl-", "pcs-trk-", "pcs-conflict-", "pcs-cancel-modal", "pcs-demo-", "pcs-squaretest"];
  var CONFIRM_WORD = "DELETE";
  var TEXT = {
    title: "Delete your PCS account?",
    intro: "This sends PCS a request to delete your rider account. PCS reviews every request and handles it within 30 days.",
    removes: [
      "PCS receives your deletion request right away, with the rides you booked from this phone so we can confirm it is you.",
      "PCS reviews the request and deletes your account information within 30 days, or contacts you first if we need to confirm it is you.",
      "Right after the request is sent, your profile, saved rides, PINs and tracking links on this phone are erased and you are logged out."
    ],
    keeps: "PCS keeps the records the law requires: payment and tax records (amount, date and route of past rides, and Square's own payment records) for up to 7 years, and the record that you agreed to the Terms.",
    blocked: "You have a ride in progress. Finish or cancel it first, then delete your account.",
    done: "Your deletion request was sent. PCS will review it and handle it within 30 days. The PCS data on this phone was erased.",
    fail: "We couldn't reach PCS to send your request. Nothing was erased. Check your connection and try again."
  };

  function lsKeys(ls) { var out = []; try { for (var i = 0; i < ls.length; i += 1) out.push(ls.key(i)); } catch (e) {} return out; }

  /* [{rideCode, riderKey}] for every ride this phone booked (the Worker checks each key against the ride's pinned owner) */
  function riderKeys(ls) {
    var out = [];
    lsKeys(ls).forEach(function (k) {
      if (!k || k.indexOf(KEY_PREFIX) !== 0) return;
      var code = k.slice(KEY_PREFIX.length).toUpperCase(), v = "";
      try { v = ls.getItem(k) || ""; } catch (e) { v = ""; }
      if (/^[A-HJ-NP-Z2-9]{8}$/.test(code) && /^[a-f0-9]{32,64}$/.test(v)) out.push({ rideCode: code, riderKey: v });
    });
    return out.slice(0, 100);
  }

  function buildRequest(ls, email) {
    return { email: String(email || "").trim().toLowerCase().slice(0, 160), rides: riderKeys(ls) };
  }

  function localKeysToRemove(ls, native) {
    return lsKeys(ls).filter(function (k) {
      if (!k) return false;
      if (native) return true; /* the App Store rider app keeps only rider data */
      return RIDER_PREFIXES.some(function (p) { return k.indexOf(p) === 0; });
    });
  }

  function wipeLocal(ls, ss, native) {
    var gone = localKeysToRemove(ls, native);
    gone.forEach(function (k) { try { ls.removeItem(k); } catch (e) {} });
    try { if (native && ss && ss.clear) ss.clear(); } catch (e) {}
    return gone.length;
  }

  function hooks() { return w.__pcsRiderHooks || {}; }
  function isNative() { return !!(w.PCS_NATIVE && w.PCS_NATIVE.isNativeApp && w.PCS_NATIVE.isNativeApp()); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function sheetHtml(blocked) {
    return '<div class="pcs-del-sheet" role="document">' +
      '<h2 id="pcs-del-title">' + esc(TEXT.title) + "</h2>" +
      (blocked
        ? '<p class="pcs-del-msg" id="pcs-del-blocked" role="alert">' + esc(TEXT.blocked) + "</p>" +
          '<div class="pcs-del-foot"><button class="btn" type="button" id="pcs-del-cancel">OK</button></div>'
        : "<p>" + esc(TEXT.intro) + "</p>" +
          "<p><strong>What happens</strong></p><ul>" + TEXT.removes.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
          "<p><strong>What PCS keeps</strong></p><p>" + esc(TEXT.keeps) + "</p>" +
          '<label for="pcs-del-word">Type ' + CONFIRM_WORD + " to confirm</label>" +
          '<input id="pcs-del-word" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false">' +
          '<p class="pcs-del-msg" id="pcs-del-msg" role="alert"></p>' +
          '<div class="pcs-del-foot"><button class="btn ghost" type="button" id="pcs-del-cancel">Keep my account</button>' +
          '<button class="btn pcs-del-go" type="button" id="pcs-del-go" disabled>Delete my account</button></div>') +
      "</div>";
  }

  function style(doc) {
    if (doc.getElementById("pcs-del-style")) return;
    var st = doc.createElement("style");
    st.id = "pcs-del-style";
    st.textContent = ".pcs-del-back{position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.65);display:flex;align-items:flex-end;justify-content:center;padding:12px}" +
      ".pcs-del-sheet{background:#0f2440;color:#f4f6fa;max-width:520px;width:100%;max-height:90vh;overflow:auto;border-radius:16px;padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));font:16px/1.45 system-ui,-apple-system,sans-serif}" +
      ".pcs-del-sheet h2{margin:0 0 8px;font-size:20px;color:#0b6b3a}.pcs-del-sheet ul{margin:4px 0 10px 18px;padding:0}" +
      ".pcs-del-sheet input{width:100%;font-size:18px;padding:10px;border-radius:10px;border:1px solid #6b7f99;margin:6px 0}" +
      ".pcs-del-foot{display:flex;gap:10px;margin-top:10px}.pcs-del-foot .btn{flex:1;min-height:48px}" +
      ".pcs-del-go{background:#0b6b3a !important;color:#fff !important}.pcs-del-go[disabled]{opacity:.45}.pcs-del-msg{color:#ffd28a;min-height:1em}";
    doc.head.appendChild(st);
  }

  function close(doc) { var el = doc.getElementById("pcs-del"); if (el && el.parentNode) el.parentNode.removeChild(el); }

  function open() {
    var doc = w.document, h = hooks();
    close(doc); style(doc);
    var blocked = !!(h.hasActiveRide && h.hasActiveRide());
    var back = doc.createElement("div");
    back.className = "pcs-del-back"; back.id = "pcs-del";
    back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-labelledby", "pcs-del-title");
    back.innerHTML = sheetHtml(blocked);
    doc.body.appendChild(back);
    doc.getElementById("pcs-del-cancel").addEventListener("click", function () { close(doc); });
    if (blocked) return;
    var word = doc.getElementById("pcs-del-word"), go = doc.getElementById("pcs-del-go"), msg = doc.getElementById("pcs-del-msg");
    word.addEventListener("input", function () { go.disabled = String(word.value || "").trim().toUpperCase() !== CONFIRM_WORD; });
    go.addEventListener("click", function () {
      if (go.disabled) return;
      go.disabled = true; word.disabled = true; msg.textContent = "Deleting…";
      run().then(function () {
        var sheet = back.querySelector(".pcs-del-sheet");
        sheet.innerHTML = '<h2 id="pcs-del-title">Request sent</h2><p id="pcs-del-done">' + esc(TEXT.done) + '</p><div class="pcs-del-foot"><button class="btn" type="button" id="pcs-del-ok">OK</button></div>';
        doc.getElementById("pcs-del-ok").addEventListener("click", function () { close(doc); });
      }).catch(function () { msg.textContent = TEXT.fail; go.disabled = false; word.disabled = false; });
    });
  }

  /* server first (it needs the ride keys), then wipe the phone, then log out */
  function run() {
    var h = hooks(), ls = w.localStorage, ss = null, native = isNative();
    try { ss = w.sessionStorage; } catch (e) { ss = null; }
    var demo = !!(h.isDemo && h.isDemo());
    var email = h.email ? h.email() : "";
    var serverStep = demo ? Promise.resolve({ ok: true, demo: true }) :
      (w.__pcsDeleteFetch || w.fetch)(WORKER + "/rider/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildRequest(ls, email)) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { if (!res.ok || !d || d.ok !== true) throw new Error("delete"); return d; }); });
    return serverStep.then(function (d) {
      if (demo && w.PCSDemo && w.PCSDemo.end) w.PCSDemo.end();
      wipeLocal(ls, ss, native);
      try { if (h.afterDelete) h.afterDelete(); } catch (e) {}
      return d;
    });
  }

  if (w.document && w.document.addEventListener) {
    w.document.addEventListener("click", function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest("#delete-account") : null;
      if (!t) return;
      ev.preventDefault();
      open();
    });
  }
  w.PCSAccountDelete = { open: open, run: run, riderKeys: riderKeys, buildRequest: buildRequest, localKeysToRemove: localKeysToRemove, wipeLocal: wipeLocal, TEXT: TEXT, CONFIRM_WORD: CONFIRM_WORD };
})(typeof window !== "undefined" ? window : this);
