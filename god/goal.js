/* PCS Monthly Goal (Matthew) - v76h-test (only with ?goalsync=1 on this device, else exactly v76g): God sign-in links the backup (30-day device token from the God PIN), Sync now button + last-synced date/time, new device always offered Restore, both devices converge on one data key (remote key adopted after the ledger password opens it, local data merged first, never wiped), PIN stays per device, local pre-sync copy kept. v76g: end-to-end encrypted backup + phone/iPad sync through the pcs-pay Worker (/ledger/vault/get|put, God sign-in token); server holds ciphertext only; per-entry merge with tombstones, settings last-write-wins; status line Backed up / Saving; new device restores with the ledger password. v76f: 'Set year total' - one real year-to-date starting amount through yesterday (optional per-source split) replaces every old YTD/year set (backup kept, 'Restore previous year totals'); entries on or before that date are inside it (never counted twice), later entries add on. Also 'Start year fresh' clears every YTD/year adjustment set (and any leftover old year adjustment entries) for all sources, keeps a backup inside the encrypted store with 'Restore previous year totals'; real entries, month sets, week/month/today math untouched; Year remaining shows 'ahead by' past goal. v76e: 'Fuel & expenses' replaced by 'Other' (positive income, in every total); expense and negative rows removed; work days Mon-Sat; partial weeks at the month's edges count only their in-month days; Sunday is the catch-up day and counts only if 'Working this Sunday' is on or Sunday income is logged; month daily pace uses work days left including today (Oct 14 = 15); Saturday shows 'Sunday catch-up needed'; on a worked Sunday today's goal = week remaining before Sunday. v76d: lock screens - 4th PIN digit unlocks by itself, keypad Done submits, Unlock works on the first tap (the pointerdown that closed the keypad shifted the page so the click missed the button). v76c: full step-by-step line only after Recalculate today; setup text reworded positively. v76b: today's goal is SNAPSHOT once a day {date, goal, weekly, weekBeforeToday, daysLeft} on first open/unlock and stays fixed all day; big Recalculate today button; 'Set today's goal' box counts for today only; Today remaining shows 'ahead by'; 'Rolled over from yesterday' removed; Week check card lists every entry Mon..yesterday so extra past entries are easy to spot. v76a: matches Matthew's morning math. Weeks left = whole Monday weeks left in the month (this week counts 1); weekly = month remaining at the start of this week / weeks left, optional round up (weekRound, e.g. 100); days left = Mon-Sat left this week including today (typed days only count on the day typed); today = week remaining before today / days left, rounded UP to the cent; month pace line; migrated month sets built from old year adjustments are dropped (doubling fix); week income comes from real entries only. v75z: weeks left prorated by working days (Mon-Sat) in the month; 'How today's goal was figured' line with every number; warning when month income before this week already passes the monthly goal; Adjustments show which past entries sit inside a YTD set. v75y: Adjustments are SET values (YTD and Month to date replace, never add); one-time migration of old adjustment entries keeping totals; Adjustments list + Past entries with Undo; month > year blocked; old heuristic repair removed. v75w: foolproof month repair - per source, if Month > Year, or Month > 40% of Year (March on), every adjustment dated this month (any scope) moves to Jan 1 and merges; a single non-adjustment entry this month bigger than 40% of Year moves too; visible 'goal v75w' label. v75v: robust repair - a month-to-date adjustment that is really a year figure (>40% of that source's YTD from March on, or >2x a plausible month) is re-dated to Jan 1 and netted with Apply's negative year remainder; Apply treats MTD >= 90% of YTD as YTD only. v75u: big on-screen 9-key pad (1-9 . 0 del, Clear, Done) on every money/number box; 'Use iPad keyboard' fallback. v75t: every money/number box opens the number pad (numPad helper after each render). v75s: tappable goal overrides, adjustment re-dating/repair, goals never negative. v75r: goal cascade + YTD totals. v75g: runs INSIDE God mode as its own Home panel (God Home > Monthly Goal).
   Own password + PIN, separate from God sign-in. v76g: encrypted copy also backed up to the pcs-pay Worker (ciphertext only).
   Ported from the former standalone /ledger/ app; same IndexedDB vault.
   Local-first: all data lives on this device in IndexedDB, AES-GCM encrypted with a key derived from Matthew's own
   password (PBKDF2-SHA256, 600,000 rounds, random salt) via a random data key. Password once per 24 h; a 4-digit PIN
   (data key wrapped by a PIN key, PBKDF2 1,000,000 rounds) unlocks until that expires; 5 wrong PINs wipe the PIN copy. The password itself is never stored. Wrong password = data
   cannot decrypt. No network calls (CSP connect-src 'none'). Back up with "Export encrypted backup". */
(function () {
  "use strict";
  var GL_CSS = '#gl-screen{--bg:#0b1f0b;--card:#102810;--line:#2e5a2e;--green:#3fae5a;--lite:#7ee08f;--gold:#d4af37;--goldt:#f0d48a;--red:#ff8a80;--txt:#eef5ee}#gl-screen,#gl-screen *{box-sizing:border-box}#gl-screen,#gl-screen{margin:0;background:var(--bg);color:var(--txt);font:16px/1.35 -apple-system,system-ui,Segoe UI,Roboto,sans-serif}#gl-screen main{max-width:760px;margin:0 auto;padding:14px 14px 80px}#gl-screen h1{color:var(--goldt);font-size:24px;margin:6px 0 10px}#gl-screen .card{border:1px solid var(--line);border-radius:14px;padding:12px;margin:10px 0;background:var(--card)}#gl-screen .card.hero{border:2px solid var(--gold)}#gl-screen .card.day{border:2px solid var(--green);text-align:center;background:#0f300f}#gl-screen .card b.t{color:var(--goldt);font-size:17px}#gl-screen .grid{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}#gl-screen .big{flex:1 1 30%;min-width:110px;background:#163a16;border:1px solid var(--green);border-radius:10px;padding:8px}#gl-screen .big .v{font-size:22px;font-weight:900}#gl-screen .neg{color:var(--red)}#gl-screen .pos{color:var(--lite)}#gl-screen .fine{font-size:13px;color:#b9cdb9}#gl-screen table{width:100%;border-collapse:collapse}#gl-screen td,#gl-screen th{padding:4px 3px}#gl-screen td.r,#gl-screen th.r{text-align:right}#gl-screen tr.b{border-top:1px solid var(--line)}#gl-screen input,#gl-screen select{font-size:16px;padding:9px;border-radius:10px;border:1px solid #9ab79a;background:#fff;color:#000}#gl-screen .btn{font-weight:800;border-radius:12px;padding:10px 16px;border:2px solid var(--gold);background:linear-gradient(#f0d48a,#d4af37);color:#0b1f0b;cursor:pointer;font-size:16px}#gl-screen .btn.ghost{background:transparent;color:var(--goldt)}#gl-screen .total{font-size:42px;font-weight:900;color:var(--lite)}#gl-screen #gl-q-amt{font-size:28px;width:170px;text-align:right}#gl-screen label{display:inline-block;margin:4px 8px 4px 0}#gl-screen label span{display:block}#gl-screen .lock{max-width:420px;margin:12vh auto;padding:20px}#gl-screen .err{color:var(--red);min-height:1.2em}#gl-screen .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center}#gl-screen .btn.ghost{background:#f3f4f6;color:#1a1a1a;border:2px solid #6b7280}#gl-screen .lock{color:#eef5ee}#gl-screen summary{cursor:pointer}#gl-screen input,#gl-screen .gl-ovin{pointer-events:auto;touch-action:manipulation;-webkit-user-select:text;user-select:text;position:relative;z-index:2}#gl-screen .gl-ovin::placeholder{color:#555;opacity:1}#gl-close{position:fixed;top:max(40px,calc(10px + env(safe-area-inset-top)));right:max(16px,env(safe-area-inset-right));z-index:9101;min-height:52px;min-width:120px;font-size:20px;font-weight:900;border-radius:14px;border:2px solid #fff;background:#1f8a3b;color:#fff;cursor:pointer}#gl-screen main{padding-top:100px}#gl-kp{display:none;position:fixed;left:0;right:0;bottom:0;z-index:9102;background:#0b3d17;border-top:3px solid #3fae5a;padding:10px max(10px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-shadow:0 -6px 24px rgba(0,0,0,.6)}#gl-kp .kp-top{display:flex;align-items:center;gap:10px;max-width:520px;margin:0 auto 8px}#gl-kp #gl-kp-lbl{flex:1;text-align:center;color:#fff;font-weight:800;font-size:17px}#gl-kp .kp-g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:520px;margin:0 auto}#gl-kp button{-webkit-user-select:none;user-select:none;touch-action:manipulation;cursor:pointer}#gl-kp .kp-g button{min-height:68px;font-size:32px;font-weight:800;border-radius:14px;border:2px solid #1f8a3b;background:#fff;color:#0b1f0b}#gl-kp .kp-g button:active{background:#c8f0d0}#gl-kp.whole button[data-k=\".\"]{visibility:hidden}#gl-kp.hold button[data-k=\"sys\"]{display:none}#gl-kp .kp-sm{min-height:48px;padding:8px 14px;font-size:16px;font-weight:800;border-radius:12px;border:2px solid #fff;background:#1f8a3b;color:#fff}#gl-kp .kp-clr{background:#fff;color:#0b1f0b;border-color:#1f8a3b}#gl-kp .kp-done{display:block;width:100%;max-width:520px;margin:10px auto 0;min-height:68px;font-size:26px;font-weight:900;border-radius:14px;border:2px solid #fff;background:#1f8a3b;color:#fff}#gl-screen.kp-open #gl-close{display:none}#gl-kb-tog{position:fixed;left:max(12px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom));z-index:9101;min-height:44px;padding:8px 14px;font-size:15px;font-weight:800;border-radius:12px;border:2px solid #fff;background:#1f8a3b;color:#fff}#gl-screen.kp-open #gl-kb-tog{display:none!important}#gl-screen #gl-fuel-log{margin:8px 0 0;padding:0 0 0 1.2em;max-height:22em;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}#gl-screen #gl-past{text-align:left}#gl-screen #gl-past .gl-past-scroll{max-height:248px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}#gl-screen #gl-past .gl-pastday{display:block;width:100%;background:none;border:0;padding:0;margin:0;color:inherit;font:inherit;font-weight:700;text-align:left;cursor:pointer;touch-action:manipulation}#gl-screen #gl-past .gl-pastday[aria-pressed=true]{box-shadow:inset 0 0 0 2px #7ee08f}#gl-screen #gl-b-return-today{display:inline-block;width:auto;margin:0 0 6px;min-height:48px;font-size:17px;font-weight:900;touch-action:manipulation}#gl-screen #gl-fuel-month{margin:8px 0 4px}#gl-screen #gl-fuel-month .gl-fuel-mrow{display:flex;flex-wrap:wrap;gap:8px}#gl-screen #gl-fuel-month .gl-fuel-mrow + .gl-fuel-mrow{margin-top:8px}#gl-screen #gl-fuel-month .gl-fuel-mbox{flex:1 1 0;min-width:96px;text-align:center;background:#163a16;border:1px solid #1f8a3b;border-radius:10px;padding:8px}#gl-screen #gl-fuel-month .gl-fuel-mrow2 .gl-fuel-mbox{min-width:140px}#gl-screen #gl-fuel-month .gl-fuel-mbox .v{font-size:22px;font-weight:900;color:var(--lite)}#gl-screen #gl-fuel-month #gl-fuel-m-label{margin:6px 0 0}#gl-screen .gl-month-folder{margin:8px 0 0}#gl-screen .gl-month-pick{margin:10px 0 0;display:flex;flex-direction:column;gap:4px}#gl-screen .gl-month-pick select{width:100%;min-height:44px;font-weight:700}#gl-screen .gl-month-view{margin:6px 0 0}#gl-screen .gl-month-folder ul{margin:8px 0 0;padding:0 0 0 1.2em}@media (max-width:1032px){#gl-screen .gl-month-folder{padding-right:148px}#gl-screen .gl-month-folder li,#gl-screen .gl-month-folder summary{overflow-wrap:anywhere}}#gl-screen .gl-month-folder > summary.gl-month-btn{display:inline-block;white-space:nowrap;list-style:none;min-height:52px;padding:10px 18px;font-size:20px;font-weight:900;line-height:1.4;border-radius:14px;border:2px solid #fff;background:#1f8a3b;color:#fff;cursor:pointer;-webkit-user-select:none;user-select:none;touch-action:manipulation}#gl-screen .gl-month-folder > summary.gl-month-btn::-webkit-details-marker{display:none}#gl-screen .gl-month-folder > summary.gl-month-btn::marker{content:""}#gl-screen .gl-month-folder > .gl-month-total{margin:8px 0 0}';
  var ITER = 600000, LOCK_MS = 5 * 60000, MINPW = 10;
  var LINES = [["pcs", "PCS (private clients)"], ["uber", "Uber"], ["lyft", "Lyft"], /* v76j (Matthew 10/19): PCS first + the default pick */ ["ofc", "Officiating (Football/Softball)"], ["va", "VA"], ["cash", "Cash"], ["oth", "Other"]];
  var EXP = [["exp", "Old fuel & expenses"]]; /* v76e: kept only so old entries still show; never offered, never in totals */
  var dek = null, D = null, lastAct = Date.now(), app = null;
  var PIN_ITER = 1000000, PIN_TTL = 24 * 3600000, PIN_TRIES = 5;

  /* ---------- storage ---------- */
  function idb() { return new Promise(function (ok, no) { var r = indexedDB.open("pcs-ledger", 1); r.onupgradeneeded = function () { r.result.createObjectStore("kv"); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  function kvGet(k) { return idb().then(function (db) { return new Promise(function (ok, no) { var q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; }); }); }
  function kvPut(k, v) { return idb().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = function () { ok(); }; t.onerror = function () { no(t.error); }; }); }); }
  function kvDel(k) { return idb().then(function (db) { return new Promise(function (ok) { var t = db.transaction("kv", "readwrite"); t.objectStore("kv").delete(k); t.oncomplete = function () { ok(); }; t.onerror = function () { ok(); }; }); }); }
  var enc = new TextEncoder(), dec = new TextDecoder();
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  /* KEK from a secret (password or PIN): PBKDF2-SHA256 -> AES-GCM key used only to wrap/unwrap the data key */
  function kek(secret, s, iter) { return crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]).then(function (b) {
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: s, iterations: iter, hash: "SHA-256" }, b, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]); }); }
  function wrap(k, key) { var iv = rnd(12); return crypto.subtle.wrapKey("raw", key, k, { name: "AES-GCM", iv: iv }).then(function (w) { return { iv: Array.from(iv), w: new Uint8Array(w) }; }); }
  function unwrap(k, rec) { return crypto.subtle.unwrapKey("raw", rec.w, k, { name: "AES-GCM", iv: new Uint8Array(rec.iv) }, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); }
  /* vault v2 = { salt, iter, pw:{iv,w} (data key wrapped by password KEK), iv, ct (data encrypted by data key) } */
  function sealData(obj, key) { var iv = rnd(12); return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, enc.encode(JSON.stringify(obj))).then(function (ct) { return { iv: Array.from(iv), ct: new Uint8Array(ct) }; }); }
  function openData(v, key) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(v.iv) }, key, v.ct).then(function (pt) { return JSON.parse(dec.decode(pt)); }); }
  function openWithPassword(v, pw) { return kek(pw, new Uint8Array(v.salt), v.iter || ITER).then(function (k) { return unwrap(k, v.pw); }).then(function (key) { return openData(v, key).then(function (d) { return { key: key, d: d }; }); }); }
  function save(local) { if (!D || !dek) return Promise.resolve(); stamp(D); var key = dek, d = D; return kvGet("vault").then(function (v) { return sealData(d, key).then(function (x) { v.iv = x.iv; v.ct = x.ct; return kvPut("vault", v); }); }).then(function () { if (!local) { SY.state = "saving"; syncLine(); syncSoon(); } }).catch(function (e) { alert("Not saved: " + e.message); }); }
  /* ---------- v76g: end-to-end encrypted backup + phone/iPad sync ----------
     The same vault record kept in IndexedDB (salt, password-wrapped data key, AES-GCM ciphertext with a fresh IV every save)
     is sent to the pcs-pay Worker (/ledger/vault/get|put, God sign-in token). The server only ever holds ciphertext.
     Merge: entries by id (newer edit wins, tombstones remove), settings / adjustments / year total last-write-wins per key. */
  var SYNC_URL = ((typeof window !== "undefined" && window.PCS_PAY_WORKER) || "https://pcs-pay.pcsrides.workers.dev").replace(/\/+$/, "") + "/ledger/vault/";
  /* v76h-test: preview flag. ?goalsync=1 turns it on for this device (remembered), ?goalsync=0 turns it off. Off = v76g behaviour unchanged. */
  var GS_KEY = "pcsGoalSyncTest";
  function gsFlag() { try { var m = /[?&]goalsync=([01])\b/.exec(String((typeof location !== "undefined" && location.search) || "")); if (m) { if (m[1] === "1") localStorage.setItem(GS_KEY, "1"); else localStorage.removeItem(GS_KEY); } return localStorage.getItem(GS_KEY) === "1"; } catch (e) { return false; } }
  var GS = gsFlag();
  var KEYED = ["settings", "adj", "dayHrs", "fuel"] /* fuel stays out of the income totals */, SKIP = { entries: 1, _sync: 1 };
  function gsSet(on) { GS = !!on; if (GS) SKIP.pin = 1; else delete SKIP.pin; } /* v76h: the 4-digit PIN stays on each device (never synced) */
  gsSet(GS);
  function hsh(x) { var s = JSON.stringify(x === undefined ? null : x), h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); }
  function keyMap(d) { var o = {}; Object.keys(d).forEach(function (k) { if (SKIP[k]) return; if (KEYED.indexOf(k) !== -1 && d[k] && typeof d[k] === "object") Object.keys(d[k]).forEach(function (j) { o[k + "." + j] = d[k][j]; }); else o[k] = d[k]; }); return o; }
  function keySet(d, p, v) { var i = p.indexOf("."); if (i > 0 && KEYED.indexOf(p.slice(0, i)) !== -1) { var t = d[p.slice(0, i)] = d[p.slice(0, i)] || {}; if (v === undefined) delete t[p.slice(i + 1)]; else t[p.slice(i + 1)] = v; } else if (v === undefined) delete d[p]; else d[p] = v; }
  /* record what changed since the last stamp: new/edited entries and keys get a time, removed ones a tombstone */
  function stamp(d, now) { now = now || Date.now(); var S = d._sync = d._sync || {}; ["mt", "tomb", "kt", "kdel", "es", "ks"].forEach(function (k) { S[k] = S[k] || {}; }); var ch = 0;
    Object.keys(d.entries).forEach(function (id) { var h = hsh(d.entries[id]); if (S.es[id] !== h) { S.es[id] = h; S.mt[id] = now; ch++; } });
    Object.keys(S.es).forEach(function (id) { if (!d.entries[id]) { delete S.es[id]; delete S.mt[id]; S.tomb[id] = now; ch++; } });
    var km = keyMap(d); Object.keys(km).forEach(function (k) { var h = hsh(km[k]); if (S.ks[k] !== h) { S.ks[k] = h; S.kt[k] = now; delete S.kdel[k]; ch++; } });
    Object.keys(S.ks).forEach(function (k) { if (!(k in km)) { delete S.ks[k]; delete S.kt[k]; S.kdel[k] = now; ch++; } });
    return ch; }
  function merge(a, b) { stamp(a); stamp(b); var A = a._sync, B = b._sync, out = { entries: {}, _sync: { mt: {}, tomb: {}, kt: {}, kdel: {}, es: {}, ks: {} } }, O = out._sync, ids = {};
    [a.entries, b.entries, A.tomb, B.tomb].forEach(function (m) { Object.keys(m).forEach(function (id) { ids[id] = 1; }); });
    Object.keys(ids).forEach(function (id) { var ea = a.entries[id], eb = b.entries[id], ta = ea ? A.mt[id] || 0 : -1, tb = eb ? B.mt[id] || 0 : -1, tomb = Math.max(A.tomb[id] || 0, B.tomb[id] || 0);
      var e = tb > ta ? eb : ea, t = Math.max(ta, tb);
      if (e && t > tomb) { out.entries[id] = JSON.parse(JSON.stringify(e)); O.mt[id] = t; O.es[id] = hsh(e); } else if (tomb) O.tomb[id] = tomb; });
    var ka = keyMap(a), kb = keyMap(b), ks = {}; [ka, kb, A.kdel, B.kdel].forEach(function (m) { Object.keys(m).forEach(function (k) { ks[k] = 1; }); });
    Object.keys(ks).forEach(function (k) { var c = [[k in ka ? A.kt[k] || 0 : -1, ka[k], 1], [k in kb ? B.kt[k] || 0 : -1, kb[k], 1], [A.kdel[k] || -1, undefined, 0], [B.kdel[k] || -1, undefined, 0]].sort(function (x, y) { return y[0] - x[0] || y[2] - x[2]; })[0];
      if (c[2]) { keySet(out, k, JSON.parse(JSON.stringify(c[1] === undefined ? null : c[1]))); O.kt[k] = c[0]; O.ks[k] = hsh(c[1]); } else O.kdel[k] = c[0]; });
    if (SKIP.pin && a.pin) out.pin = a.pin; /* v76h: keep this device's PIN */
    out.settings = out.settings || {}; return out; }
  function b64(u) { var s = ""; u = new Uint8Array(u); for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function packVault(v) { return { v: v.v || 2, kdf: v.kdf || "PBKDF2-SHA256", salt: b64(v.salt), iter: v.iter || ITER, pw: { iv: b64(v.pw.iv), w: b64(v.pw.w) }, iv: b64(v.iv), ct: b64(v.ct) }; }
  function unpackVault(p) { return { v: p.v, kdf: p.kdf, salt: Array.from(unb64(p.salt)), iter: p.iter, pw: { iv: Array.from(unb64(p.pw.iv)), w: unb64(p.pw.w) }, iv: Array.from(unb64(p.iv)), ct: unb64(p.ct) }; }
  var SY = { ver: 0, busy: false, again: false, t: null, retry: null, state: "", at: 0, pw: "" };
  function godTok() { try { var t = localStorage.getItem("pcs-god-queue-token") || ""; return (Number(t.split(".")[1]) || 0) > Date.now() + 60000 ? t : ""; } catch (e) { return ""; } }
  function godTokSet(t) { try { if (t) localStorage.setItem("pcs-god-queue-token", t); } catch (e) {} }
  function api(op, body) { var tk = godTok(); if (!tk) return Promise.reject({ auth: 1 });
    return fetch(SYNC_URL + op, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ godToken: tk }, body || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (j && j.godToken) godTokSet(j.godToken); if (r.status === 409) return j; if (r.status === 401 || r.status === 403) throw { auth: 1 }; if (!r.ok) throw new Error(j.error || "HTTP " + r.status); return j; }); }); }
  function syncLine() { if (GS) return gsLine(); var el = document.getElementById("gl-sync"); if (!el) return; var t = SY.at ? new Date(SY.at).toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }) : "";
    el.textContent = SY.state === "saving" ? "Saving\u2026" : SY.state === "ok" ? "Backed up " + t : SY.state === "wait" ? "Saved on this device \u00b7 backup resumes when online" : SY.state === "auth" ? "Saved on this device \u00b7 sign in to God mode to back up" : SY.state === "pw" ? "Saved on this device \u00b7 enter your ledger password once to link the backup" : "Saved on this device"; }
  /* v76h-test: last synced date + time (Central), Sync now, link-this-device box */
  function syncAtTxt(ms) { if (!ms) return ""; return new Date(ms).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " CT"; }
  function gsLineTxt() { var last = SY.at ? "Last synced " + syncAtTxt(SY.at) : "Waiting for the first sync";
    return SY.state === "saving" ? "Syncing\u2026" : SY.state === "ok" ? "Synced \u00b7 last synced " + syncAtTxt(SY.at) : SY.state === "wait" ? "Saved on this device \u00b7 sync resumes when online \u00b7 " + last
      : SY.state === "auth" ? "Saved on this device \u00b7 link this device with your God mode PIN" : SY.state === "pw" ? "Saved on this device \u00b7 enter your iPad ledger password once to join the backup" : "Saved on this device \u00b7 " + last; }
  function gsLine() { var el = document.getElementById("gl-sync"); if (el) el.textContent = gsLineTxt();
    var lk = document.getElementById("gl-gs-link"); if (lk) lk.style.display = SY.state === "auth" ? "" : "none";
    var rp = document.getElementById("gl-b-joinpw"); if (rp) rp.style.display = SY.state === "pw" ? "" : "none";
    var b = document.getElementById("gl-b-syncnow"); if (b) { b.disabled = SY.state === "saving"; b.textContent = SY.state === "saving" ? "Syncing\u2026" : "Sync now"; } }
  function gsBarHtml() { return '<div class="card" id="gl-syncbar" style="border:2px solid #3fae5a;background:#e8f7ea;color:#0b1f0b"><div class="row" style="justify-content:space-between">' +
      '<span id="gl-sync" style="color:#0b3d17;font-weight:800;font-size:16px"></span><button type="button" class="btn" id="gl-b-syncnow" style="background:#1f8a3b;color:#fff;border-color:#0b3d17;font-size:18px;min-height:48px">Sync now</button></div>' +
      '<div id="gl-gs-link" style="display:none;margin-top:8px"><input type="password" id="gl-gpin" inputmode="numeric" autocomplete="off" aria-label="God mode PIN" placeholder="God mode PIN" style="width:60%"> <button type="button" class="btn" id="gl-b-link" style="background:#1f8a3b;color:#fff;border-color:#0b3d17">Link this device</button><div id="gl-link-msg" style="color:#0b3d17;font-weight:700;min-height:1.2em"></div></div>' +
      '<button type="button" class="btn ghost" id="gl-b-joinpw" style="display:none;margin-top:8px">Enter iPad ledger password</button></div>'; }
  /* trade the God mode PIN for the 30-day God device token (same token the queue panel already uses); the PIN itself is never stored */
  function godLink(pin) { if (godTok()) return Promise.resolve(true); if (!pin) return Promise.resolve(false);
    return fetch(SYNC_URL + "get", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ godPassword: String(pin) }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (r.ok && j && j.godToken) { godTokSet(j.godToken); return true; } return false; }); })
      .catch(function () { return false; }); }
  function gsClick(e) { var t = e.target && e.target.closest ? e.target.closest("#gl-b-syncnow,#gl-b-link,#gl-b-joinpw") : null; if (!t || !GS) return;
    if (t.id === "gl-b-syncnow") { clearTimeout(SY.t); syncNow(); return; }
    if (t.id === "gl-b-joinpw") { joinScreen(); return; }
    var m = document.getElementById("gl-link-msg"), pin = (document.getElementById("gl-gpin") || {}).value || "";
    if (!pin) { if (m) m.textContent = "Type your God mode PIN."; return; } if (m) m.textContent = "Linking\u2026";
    godLink(pin).then(function (ok) { var x = document.getElementById("gl-gpin"); if (x) x.value = ""; if (ok) { if (m) m.textContent = "Linked. Syncing now\u2026"; syncNow(); } else if (m) m.textContent = "That PIN didn\u2019t link. Check it and try again, or sign out of God mode and back in."; }); }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("click", gsClick);
  /* v76h-test: this device's ledger uses a different key than the backup (e.g. a ledger was started on the phone first).
     Open the backup with the iPad ledger password, merge it into what is here (nothing local is dropped), then use the backup's key from now on. */
  function adoptRemote(rv, o) { var lp = D && D.pin; D = merge(D, o.d); if (lp) D.pin = lp; dek = o.key;
    return kvGet("vault").then(function (v) { v = v || {}; v.v = rv.v || 2; v.kdf = rv.kdf || "PBKDF2-SHA256"; v.salt = rv.salt; v.iter = rv.iter; v.pw = rv.pw; return sealData(D, dek).then(function (x) { v.iv = x.iv; v.ct = x.ct; return kvPut("vault", v); }); })
      .then(function () { return D.pin ? pinArm(D.pin) : null; }); }
  function joinScreen(msg) { var keep = { d: D, k: dek };
    var err = shell('<form id="gl-f-join"><p>Your backup was made on your iPad. Enter that ledger password once and this device joins it. Everything already on this device is kept and added in.</p><p><input type="password" id="gl-jpw" autocomplete="current-password" placeholder="iPad ledger password" style="width:100%"></p><button class="btn" type="submit">Join backup</button> <button class="btn ghost" type="button" id="gl-b-jback">Back</button></form>', msg);
    document.getElementById("gl-b-jback").onclick = function () { D = keep.d; dek = keep.k; if (D && dek) paint(); else lockNow(); };
    var fm = document.getElementById("gl-f-join"); lockWire(fm, document.getElementById("gl-jpw"));
    fm.onsubmit = function (e) { e.preventDefault(); if (lockBusy) return; var pw = val("gl-jpw"); if (!pw) { err.textContent = "Type the iPad ledger password."; return; } lockBusy = true; err.textContent = "Joining\u2026"; D = keep.d; dek = keep.k; var rv;
      kvGet("vault").then(function (v) { return kvPut("vault-prejoin", v); }).then(function () { return api("get"); }).then(function (r) { if (!r || !r.vault) throw { empty: 1 }; rv = unpackVault(r.vault); return openWithPassword(rv, pw); })
        .then(function (o) { return adoptRemote(rv, o); }).then(function () { SY.pw = pw; SY.ver = 0; return kvSync({ ver: 0 }); }).then(function () { start(); })
        .catch(function (x) { lockBusy = false; err.textContent = x && x.auth ? "Link this device with your God mode PIN first." : x && x.empty ? "The backup isn\u2019t on the server yet. Open Monthly Goal on your iPad with ?goalsync=1 and tap Sync now." : x && x.name === "OperationError" ? "That password doesn\u2019t match the backup. Try the one you use on your iPad." : "Couldn\u2019t reach the backup right now. Try again in a minute."; }); }; }
  function syncSoon(ms) { if (!dek) return; clearTimeout(SY.t); SY.t = setTimeout(syncNow, ms == null ? 2500 : ms); }
  function kvSync(o) { return kvGet("sync").then(function (s) { s = s || {}; if (o) { Object.assign(s, o); return kvPut("sync", s).then(function () { return s; }); } return s; }); }
  /* pull, merge, push. Safe to call any time; queued while one is running, retried when offline */
  function syncNow() { if (!dek || !D) return Promise.resolve(); if (SY.busy) { SY.again = true; return Promise.resolve(); }
    SY.busy = true; SY.state = "saving"; syncLine(); var key = dek;
    return kvSync().then(function (st) { SY.ver = st.ver || 0; if (GS && st.at && !SY.at) SY.at = st.at; if (GS && !st.ver && !st.pre) return kvGet("vault").then(function (v) { return v ? kvPut("vault-presync", v) : null; }).then(function () { return kvSync({ pre: Date.now() }); }); }).then(function () { return api("get"); }).then(function step(r) {
      var rv = r && r.vault ? unpackVault(r.vault) : null, p = Promise.resolve();
      if (rv && r.ver !== SY.ver) p = openData(rv, key).catch(function () { return SY.pw ? openWithPassword(rv, SY.pw).then(function (o) { return GS ? o : o.d; }) : Promise.reject({ pw: 1 }); })
        .then(function (rd) { if (key !== dek) throw new Error("locked");
          if (GS && rd && rd.key && rd.d) return adoptRemote(rv, rd).then(function () { key = dek; if (app && document.getElementById("gl-top")) paint(); }); /* v76h: one key for every device */
          var lp = D.pin; D = merge(D, rd); if (GS && lp) D.pin = lp; return save(true).then(function () { if (app && document.getElementById("gl-top")) paint(); }); });
      return p.then(function () { stamp(D); return kvGet("vault"); }).then(function (v) { return sealData(D, key).then(function (x) { v.iv = x.iv; v.ct = x.ct; return api("put", { vault: packVault(v), baseVer: r ? r.ver || 0 : 0 }); }); })
        .then(function (w) { if (w && w.conflict) return step(w); SY.ver = w.ver; return kvSync({ ver: w.ver, at: w.updatedAt, dirty: false }).then(function () { SY.state = "ok"; SY.at = w.updatedAt; }); }); })
      .catch(function (e) { SY.state = e && e.auth ? "auth" : e && e.pw ? "pw" : "wait"; kvSync({ dirty: true }); if (!(e && (e.auth || e.pw))) { clearTimeout(SY.retry); SY.retry = setTimeout(syncNow, 30000); } })
      .then(function () { SY.busy = false; syncLine(); if (SY.again) { SY.again = false; syncSoon(500); } }); }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", function () { syncSoon(500); });
  /* new device: pull the backup, unlock it with the ledger password, keep it here */
  function restoreScreen(msg) {
    var err = shell('<form id="gl-f-rest"><p>Bring your ledger from your backup. Enter your ledger password (the one from your iPad).</p><p><input type="password" id="gl-rpw" autocomplete="current-password" placeholder="Ledger password" style="width:100%"></p>' +
      '<p><input type="password" id="gl-rpin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4-digit PIN for this device (optional)" style="width:100%"></p>' + (GS && !godTok() ? '<p><input type="password" id="gl-rgod" inputmode="numeric" autocomplete="off" aria-label="God mode PIN" placeholder="God mode PIN (links this device)" style="width:100%"></p>' : '') + '<button class="btn" type="submit">Restore my ledger</button> <button class="btn ghost" type="button" id="gl-b-new">Start a new ledger instead</button></form>', msg);
    document.getElementById("gl-b-new").onclick = function () { firstRun(); };
    var fm = document.getElementById("gl-f-rest"); lockWire(fm, document.getElementById("gl-rpw"));
    fm.onsubmit = function (e) { e.preventDefault(); if (lockBusy) return; var pw = val("gl-rpw"), pin = val("gl-rpin"); if (!pw) { err.textContent = "Type your ledger password."; return; } if (pin && !/^\d{4}$/.test(pin)) { err.textContent = "The PIN is 4 digits."; return; }
      lockBusy = true; err.textContent = "Restoring\u2026"; var rv, gp = GS && document.getElementById("gl-rgod") ? val("gl-rgod") : "";
      (gp ? godLink(gp) : Promise.resolve()).then(function () { return api("get"); }).then(function (r) { if (!r || !r.vault) throw { empty: 1 }; rv = unpackVault(r.vault); SY.ver = 0; return openWithPassword(rv, pw); })
        .then(function (o) { dek = o.key; D = o.d; if (pin) D.pin = pin; return kvPut("vault", rv).then(function () { return save(true); }).then(function () { return D.pin ? pinArm(D.pin) : null; }); })
        .then(function () { SY.pw = pw; start(); })
        .catch(function (x) { lockBusy = false; dek = null; D = null; err.textContent = x && x.auth ? (GS ? "Type your God mode PIN above to link this device, then tap Restore." : "Sign in to God mode on this device first, then open Monthly Goal again.") : x && x.empty ? (GS ? "Your backup isn\u2019t on the server yet. On your iPad, open God mode with ?goalsync=1, open Monthly Goal and tap Sync now." : "Your backup isn\u2019t on the server yet. Open Monthly Goal on your iPad once to upload it.") : x && x.name === "OperationError" ? "That password doesn\u2019t match your ledger. Try again." : "Couldn\u2019t reach the backup right now. Try again in a minute."; }); };
  }

  function blank() { return { settings: {}, entries: {}, lastLine: "pcs" }; }

  /* ---------- PIN window: after a password unlock the data key is also wrapped with a PIN KEK, valid until the next 4 AM Central (v76j) ---------- */
  /* v76j (Matthew 10/19): the password lasts until the next 4:00 AM Central (DST-safe), then once again. */
  function ctWall(ms) { var o = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).forEach(function (x) { o[x.type] = x.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second }; }
  function ct4am(y, m, d) { var g = Date.UTC(y, m - 1, d, 4, 0, 0); for (var i = 0; i < 3; i++) { var w = ctWall(g), off = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - g; g = Date.UTC(y, m - 1, d, 4, 0, 0) - off; } return g; }
  function nextReset(ms) { ms = ms == null ? Date.now() : ms; var w = ctWall(ms), r = ct4am(w.y, w.m, w.d); if (ms >= r) { var n = new Date(Date.UTC(w.y, w.m - 1, w.d + 1)); r = ct4am(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate()); } return r; }
  if (typeof window !== "undefined") window.__glNextReset = nextReset;
  function pinArm(pin) { var s = rnd(16);
    return kek(pin, s, PIN_ITER).then(function (k) { return wrap(k, dek); }).then(function (r) { return kvPut("pin", { salt: Array.from(s), iter: PIN_ITER, iv: r.iv, w: r.w, at: Date.now(), exp: Math.min(Date.now() + PIN_TTL, nextReset(Date.now())), fails: 0 }); }); }
  function pinValid() { return kvGet("pin").then(function (p) { if (!p) return null; if (!(Number(p.exp) > Date.now()) || !(Date.now() < nextReset(Number(p.at) || (Number(p.exp) - PIN_TTL))) || (p.fails || 0) >= PIN_TRIES) return kvDel("pin").then(function () { return null; }); return p; }); }

  /* ---------- lock ---------- */
  /* v75t: number pad on every money/number box. decimal = dollars (keypad with a point), numeric = whole counts (days left, PIN). */
  function numPad(root) { if (!root || !root.querySelectorAll) return 0; var n = 0; [].forEach.call(root.querySelectorAll("input"), function (el) {
    if (el.getAttribute("data-fuel") === "gal" || el.getAttribute("data-fuel") === "ppg") { el.type = "text"; el.setAttribute("inputmode", "decimal"); el.setAttribute("autocomplete", "off"); kpMark(el, false); el.setAttribute("data-kp", "g"); el.setAttribute("data-reg", "3"); n++; return; }
    if (el.getAttribute("data-fuel") === "odo") { el.type = "text"; el.setAttribute("inputmode", "numeric"); el.setAttribute("autocomplete", "off"); kpMark(el, true); n++; return; }
    if ((el.readOnly && !kpHold(el)) || /^(password|checkbox|radio|date|time|file|hidden)$/.test(el.type) && !(el.type === "password" && el.getAttribute("inputmode") === "numeric")) return;
    var im = el.getAttribute("inputmode"), whole = el.id === "gl-s-days" || im === "numeric", money = whole || im === "decimal" || el.type === "number";
    if (!money) return; if (el.type === "number") el.type = "text";
    el.setAttribute("inputmode", whole ? "numeric" : "decimal"); el.setAttribute("pattern", whole ? "[0-9]*" : "[0-9]*[.]?[0-9]*");
    el.setAttribute("autocomplete", "off"); el.setAttribute("autocorrect", "off"); el.setAttribute("spellcheck", "false"); kpMark(el, whole); n++; }); return n; }
  /* v75u: big on-screen 9-key pad (iPadOS has none). Boxes marked by numPad get data-kp="d" (dollars, has a point) or "w" (whole: days, PIN).
     inputmode="none" does not stop iPad Safari from opening the full alphabet keyboard on a focused text or PIN box.
     v2.0m-ah: the ledger PIN and the ride and tip totals stay read-only and always use this pad, even if "Use iPad keyboard" was saved.
     v2.0m-an: the same pad holds every typed fuel box (starting odometer, price, current odometer, gallons).
     v2.0m-ao: those boxes stay above the open pad, and a typed zero price stays 0.00.
     v2.0m-ap: each saved fill stays in the list, with miles, tank, mpg, price per gallon, total, and price per mile.
     v2.0m-aq: a Done touch does not leave the pad open.
     v2.0m-au: a note or other text field closes the pad, and opening the pad blurs that text field so the iOS keyboard drops.
     v2.0m-bi: gallons is a three-decimal register (1,2,3,4 -> 1.234; Delete drops the last digit). Price stays two decimals. The point key does not insert a point. */
  var KP_KEY = "pcsGoalSysKb", kpEl = null, kpCur = null;
  function kpOn() { try { return localStorage.getItem(KP_KEY) !== "1"; } catch (e) { return true; } }
  function kpHold(el) { var id = el && el.id; return id === "gl-pin" || id === "gl-pin1" || id === "gl-pin2" || id === "gl-q-amt" || id === "gl-q-tip" || id === "gl-fuel-odo" || id === "gl-fuel-price" || id === "gl-fuel-gal" || id === "gl-fuel-miss-odo" || id === "gl-fuel-miss-gal" || id === "gl-fuel-miss-price"; }
  function kpMark(el, whole) { el.setAttribute("data-kp", whole ? "w" : "d"); if (!whole && el.type !== "password") el.setAttribute("data-reg", "1"); else el.removeAttribute("data-reg");
    if (kpHold(el) || kpOn()) el.setAttribute("inputmode", "none"); else el.setAttribute("inputmode", whole ? "numeric" : "decimal"); if (kpHold(el)) el.readOnly = true; }
  function kpRefresh() { var ov = document.getElementById("gl-screen"); if (!ov) return; [].forEach.call(ov.querySelectorAll("input[data-kp]"), function (el) {
    var hold = kpHold(el); if (hold || kpOn()) el.setAttribute("inputmode", "none"); else el.setAttribute("inputmode", el.getAttribute("data-kp") === "w" ? "numeric" : "decimal"); if (hold) el.readOnly = true; else if (!kpOn()) el.readOnly = false; });
    var t = document.getElementById("gl-kb-tog"); if (t) { t.textContent = kpOn() ? "Use iPad keyboard" : "Use big keypad"; t.style.display = kpOn() ? "none" : ""; } }
  function kpBuild() { if (kpEl) return kpEl; var d = document.createElement("div"); d.id = "gl-kp"; d.setAttribute("role", "group"); d.setAttribute("aria-label", "Number pad");
    d.innerHTML = '<div class="kp-top"><button type="button" data-k="sys" class="kp-sm">Use iPad keyboard</button><span id="gl-kp-lbl"></span><button type="button" data-k="clr" class="kp-sm kp-clr">Clear</button></div><div class="kp-g">' +
      ["1","2","3","4","5","6","7","8","9",".","0","bs"].map(function (k) { return '<button type="button" data-k="' + k + '"' + (k === "bs" ? ' aria-label="Delete">\u232b' : ">" + k) + "</button>"; }).join("") +
      '</div><button type="button" data-k="done" class="kp-done">Done</button>';
    d.addEventListener("pointerdown", function (e) { var b = kpBtn(e); if (!b) return; d.__padDown = true; e.preventDefault(); });
    d.addEventListener("mousedown", function (e) { var b = kpBtn(e); if (b) e.preventDefault(); });
    /* A cancelled pointerdown does not always produce a click (iPhone). Count the key on pointerup, and ignore the click that follows the same tap.
       A pointer that started on a field and was released on the pad (the pad opened under the cursor) is not a key. */
    d.addEventListener("pointerup", function (e) { var b = kpBtn(e), fromPad = d.__padDown; d.__padDown = false; if (!fromPad || !b || (e.pointerType === "mouse" && e.button !== 0)) return; b.__kpUp = Date.now(); kpPress(b.getAttribute("data-k")); });
    d.addEventListener("click", function (e) { var b = kpBtn(e); if (!b || (b.__kpUp && Date.now() - b.__kpUp < 700) || (d.__eatClick && Date.now() < d.__eatClick)) return; kpPress(b.getAttribute("data-k")); });
    kpEl = d; return d; }
  /* v75x (Matthew): cash-register money boxes: digits fill from the cents, 9,6,2,5 -> 96.25; Delete drops the last digit; first key after opening a box starts a new amount */
  function regDp(el) { var r = el && el.getAttribute && el.getAttribute("data-reg"); return r === "3" ? 3 : 2; }
  function regFmt(v, dp) { dp = dp === 3 ? 3 : 2; var div = dp === 3 ? 1000 : 100, raw = String(v == null ? "" : v).replace(/\D/g, ""), dg = raw.replace(/^0+/, ""); if (!dg) return raw ? (0).toFixed(dp) : ""; if (dg.length > 9) dg = dg.slice(0, 9); return (Number(dg) / div).toFixed(dp); }
  function regKey(el, k) { var dp = regDp(el), shown = el.__regFresh ? "" : String(el.value || ""), dg = shown.replace(/\D/g, "").replace(/^0+/, ""); el.__regFresh = false;
    if (k === "clr" || (k === "bs" && !dg)) dg = ""; else if (k === "bs") dg = dg.slice(0, -1); else if (/^[0-9]$/.test(k)) { if (dg.length < 9) dg += k; } else return;
    el.value = regFmt(dg, dp); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} kpFire(el); }
  if (typeof document !== "undefined") document.addEventListener("input", function (e) { var t = e.target; if (!t || !t.getAttribute || t.__regIn) return; var reg = t.getAttribute("data-reg"); if (reg !== "1" && reg !== "3") return;
    var f = regFmt(t.value, reg === "3" ? 3 : 2); if (t.value !== f) { t.value = f; try { t.setSelectionRange(f.length, f.length); } catch (x) {} } }, true);
  window.__pcsGoalRegFmt = regFmt; window.__pcsGoalRegKey = regKey; /* test hooks */
  window.__pcsKpBtn = kpBtn;
  window.__pcsNumPad = numPad;
  window.__pcsKpShow = kpShow;
  function kpFire(el) { el.dispatchEvent(new Event("input", { bubbles: true })); }
  function kpBtn(e) { var t = e && e.target; if (!t) return null; if (t.closest) { var b = t.closest("button[data-k]"); if (b) return b; } var p = t.parentElement; return p && p.closest ? p.closest("button[data-k]") : null; }
  function kpPress(k) { var el = kpCur; if (k === "done") { if (el) el.dispatchEvent(new Event("change", { bubbles: true })); var fm = el && el.form && /^gl-f-(pin|unlock)$/.test(el.form.id) ? el.form : null; kpClose(); if (fm) lockSubmit(fm); return; }
    if (k === "sys") { if (kpCur && kpHold(kpCur)) return; try { localStorage.setItem(KP_KEY, "1"); } catch (e) {} var c = kpCur; kpClose(); kpRefresh(); if (c) { c.blur(); setTimeout(function () { c.focus(); }, 30); } return; }
    if (!el) return; var reg = el.getAttribute("data-reg"); if ((reg === "1" || reg === "3") && k !== ".") return regKey(el, k); if (reg === "1" || reg === "3") return; var v = el.value, s = el.selectionStart, en = el.selectionEnd; if (s == null || el.type === "password") { s = en = v.length; }
    var whole = el.getAttribute("data-kp") === "w", nv;
    if (k === "clr") nv = "", s = 0;
    else if (k === "bs") { if (s === en && s > 0) s--; nv = v.slice(0, s) + v.slice(en); }
    else { if (k === "." && (whole || v.slice(0, s).concat(v.slice(en)).indexOf(".") >= 0)) return; nv = v.slice(0, s) + k + v.slice(en);
      if (k === "." && s === 0) { nv = "0" + nv; s++; }
      var dp = nv.indexOf("."), maxDp = el.getAttribute("data-kp") === "g" ? 3 : 2; if (dp >= 0 && nv.length - dp - 1 > maxDp) return;
      var ml = parseInt(el.getAttribute("maxlength"), 10); if (ml > 0 && nv.length > ml) return; s++; }
    el.value = nv; try { el.setSelectionRange(s, s); } catch (e) {} kpFire(el); }
  function kpPair(el) {
    var id = el && el.id, other = id === "gl-pin1" ? "gl-pin2" : id === "gl-pin2" ? "gl-pin1" : id === "gl-q-amt" ? "gl-q-tip" : id === "gl-q-tip" ? "gl-q-amt" : "";
    return other && typeof document !== "undefined" ? document.getElementById(other) : null;
  }
  function kpFromTarget(t) { while (t && t.getAttribute) { if (kpHold(t)) return t; t = t.parentNode; } return null; }
  function kpReveal(el) {
    var ov = document.getElementById("gl-screen"), d = kpEl;
    if (!ov || !d || d.style.display === "none" || !el || !el.getBoundingClientRect) return;
    var padTop = d.getBoundingClientRect().top;
    if (!(padTop > 40)) return;
    var nodes = [], fuel = document.getElementById("gl-fuel"), i, r, top = 1e9, bottom = 0;
    if (fuel && fuel.contains && fuel.contains(el) && fuel.querySelectorAll) {
      var inputs = fuel.querySelectorAll("input");
      for (i = 0; i < inputs.length; i++) if (inputs[i].getBoundingClientRect) nodes.push(inputs[i]);
    }
    var pair = kpPair(el);
    if (pair && pair.getBoundingClientRect) nodes.push(pair);
    if (!nodes.length) nodes.push(el);
    for (i = 0; i < nodes.length; i++) { r = nodes[i].getBoundingClientRect(); if (r.top < top) top = r.top; if (r.bottom > bottom) bottom = r.bottom; }
    if (bottom > padTop - 16) ov.scrollTop += bottom - (padTop - 16);
    r = el.getBoundingClientRect();
    if (r.top < 64) ov.scrollTop -= 64 - r.top;
    r = el.getBoundingClientRect();
    if (r.bottom > padTop - 16) ov.scrollTop += r.bottom - (padTop - 16);
  }
  function kpTag(t) { return String((t && (t.tagName || t.tag)) || "").toLowerCase(); }
  function kpTexting(t) { return /^(input|textarea|select)$/.test(kpTag(t)); }
  /* The note can still be the focused field when Ride amount or Tip is tapped. Blur it so iOS drops its keyboard. The pad field itself stays unfocused. */
  function kpReleaseFocus(el) {
    var active = null;
    try { active = document.activeElement; } catch (e) { active = null; }
    if (active && active !== el && kpTexting(active) && active.blur) { try { active.blur(); } catch (e2) {} }
    if (el && kpHold(el) && el.blur) { try { el.blur(); } catch (e3) {} }
  }
  function kpShow(el) { if (!el || (!kpOn() && !kpHold(el))) return; var ov = document.getElementById("gl-screen"); if (!ov) return; var d = kpBuild(); if (d.parentNode !== ov) ov.appendChild(d);
    if (kpCur && kpCur !== el) kpCur.dispatchEvent(new Event("change", { bubbles: true }));
    if (kpCur !== el) el.__regFresh = true; kpCur = el; try { [].forEach.call(document.querySelectorAll("input[data-pcs-kp-cur]"), function (x) { if (x !== el) x.removeAttribute("data-pcs-kp-cur"); }); el.setAttribute("data-pcs-kp-cur", "1"); } catch (eK) {} /* v2.0m-ei FIX 5: the drawn caret follows the box the pad fills */ d.classList.toggle("whole", el.getAttribute("data-kp") === "w"); d.classList.toggle("hold", kpHold(el)); d.style.display = "block"; ov.classList.add("kp-open");
    var lb = document.getElementById("gl-kp-lbl"); if (lb) lb.textContent = el.getAttribute("aria-label") || el.getAttribute("placeholder") || "";
    kpReleaseFocus(el);
    var m = document.getElementById("gl-app"); if (m) m.style.paddingBottom = (d.offsetHeight + 40) + "px";
    kpReveal(el);
    setTimeout(function () { kpReveal(el); }, 0); }
  /* Done hides the pad on pointerup. The click and focus from that same touch can then hit the fuel box that was underneath and open the pad again. A new touch still opens it. */
  var kpShutAt = 0;
  function kpGhost() { return kpShutAt && Date.now() - kpShutAt < 700; }
  function kpClose(keep) { kpShutAt = Date.now(); if (kpEl) kpEl.style.display = "none"; var ov = document.getElementById("gl-screen"); if (ov) ov.classList.remove("kp-open"); var m = document.getElementById("gl-app"); if (m) m.style.paddingBottom = "";
    if (kpCur && kpCur !== keep) { try { kpCur.blur(); } catch (e) {} } kpCur = null;  try { [].forEach.call(document.querySelectorAll("input[data-pcs-kp-cur]"), function (x) { x.removeAttribute("data-pcs-kp-cur"); }); } catch (eK) {} } /* v2.0m-ei FIX 5 */
  function kpWire(ov) { kpEl = null; kpCur = null;
    ov.addEventListener("focusin", function (e) { var t = e.target; if (kpGhost()) return; if (t && t.getAttribute && t.getAttribute("data-kp")) { kpShow(t); return; } if (kpTexting(t)) kpClose(t); });
    ov.addEventListener("touchstart", function (e) { var t = e.target; if (!t || !t.getAttribute || !kpHold(t)) return; if (e.cancelable !== false && e.preventDefault) e.preventDefault(); kpShow(t); }, { capture: true, passive: false });
    ov.addEventListener("pointerdown", function (e) { var t = e.target; if (t && t.getAttribute && t.getAttribute("data-kp")) { if (kpHold(t) && e.cancelable !== false && e.preventDefault) e.preventDefault(); if (kpEl) kpEl.__eatClick = Date.now() + 500; kpShow(t); return; } /* a tap on the PIN or amount opens the pad even if focus was refused */ if (!kpCur) return; if (kpEl && kpEl.contains(t)) return; if (t && t.closest && t.closest("button")) return; /* v76d: let the button's click land first; it closes the pad itself */ kpClose(); }, true);
    ov.addEventListener("click", function (e) { var held = kpFromTarget(e.target); if (held) { if (!kpGhost()) kpShow(held); return; } var t = e.target; if (kpCur && t && t.closest && t.closest("button") && !(kpEl && kpEl.contains(t))) setTimeout(kpClose, 0); });
    ov.addEventListener("keydown", function (e) { if (kpCur && e.key === "Escape" && e.target === kpCur) kpClose(); });
    var tg = document.createElement("button"); tg.type = "button"; tg.id = "gl-kb-tog"; tg.onclick = function () { try { localStorage.removeItem(KP_KEY); } catch (e) {} kpRefresh(); }; ov.appendChild(tg); kpRefresh(); }

  /* v76d: one submit at a time for the lock forms (Done, 4th digit and Unlock all land here) */
  var lockBusy = false;
  function lockSubmit(fm) { if (lockBusy || !fm) return; if (fm.requestSubmit) fm.requestSubmit(); else fm.dispatchEvent(new Event("submit", { cancelable: true })); }
  function lockWire(fm, inp) { [].forEach.call(fm.querySelectorAll("button[type=submit]"), function (b) {
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); }); b.addEventListener("mousedown", function (e) { e.preventDefault(); });
    b.addEventListener("pointerup", function (e) { if (e.pointerType === "mouse" && e.button !== 0) return; b.__kpUp = Date.now(); lockSubmit(fm); });
  });
    if (inp) { inp.setAttribute("enterkeyhint", "go"); if (!kpHold(inp)) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 0); }
    if (inp && inp.id === "gl-pw" && inp.hasAttribute("readonly")) { /* goal-login-fix: Safari skips autofill on a readonly box; editable from the first touch or key press */
      var unro = function () { inp.removeAttribute("readonly"); };
      ["touchstart", "pointerdown", "mousedown", "keydown"].forEach(function (t) { inp.addEventListener(t, unro, true); }); } }
  function shell(inner, msg) { kpClose(); lockBusy = false; app.innerHTML = '<div class="lock card"><h1>Monthly Goal</h1>' + inner + '<p class="err" id="gl-err">' + (msg || "") + "</p></div>"; numPad(app); return document.getElementById("gl-err"); }
  function lockNow(msg) { dek = null; D = null; SY.pw = ""; clearTimeout(SY.t); if (!app) return; kvGet("vault").then(function (v) { if (!v) return GS || godTok() ? restoreScreen() : firstRun(); pinValid().then(function (p) { if (p) pinScreen(p, msg); else pwScreen(msg); }); }); }
  function firstRun(msg) {
    var err = shell('<p>Create your ledger password (not your God mode password), at least ' + MINPW + ' characters, and a 4-digit PIN. ' +
      'The password is needed once a day (resets at 4 AM); in between, the PIN unlocks. Keep your password somewhere safe. It\u2019s the only way back into your ledger, so keep an encrypted backup too.</p>' +
      '<form id="gl-f-set"><p><input type="password" id="gl-pw1" autocomplete="new-password" placeholder="New password" style="width:100%"></p><p><input type="password" id="gl-pw2" autocomplete="new-password" placeholder="Repeat password" style="width:100%"></p>' +
      '<p><input type="password" id="gl-pin1" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4-digit PIN" style="width:48%"> <input type="password" id="gl-pin2" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Repeat PIN" style="width:48%"></p>' +
      '<button class="btn" type="submit">Set password &amp; PIN</button>' + (GS || godTok() ? ' <button class="btn ghost" type="button" id="gl-b-rest">Restore from backup</button>' : '') + '</form>', msg);
    var pin1 = document.getElementById("gl-pin1"); if (pin1) kpShow(pin1); /* open on the first PIN; a saved iPad-keyboard choice must not hide this pad */
    var rb0 = document.getElementById("gl-b-rest"); if (rb0) rb0.onclick = function () { restoreScreen(); };
    document.getElementById("gl-f-set").onsubmit = function (e) { e.preventDefault();
      var a = val("gl-pw1"), b = val("gl-pw2"), p1 = val("gl-pin1"), p2 = val("gl-pin2");
      if (a.length < MINPW) { err.textContent = "Use at least " + MINPW + " characters."; return; }
      if (a !== b) { err.textContent = "The two passwords do not match."; return; }
      if (!/^\d{4}$/.test(p1)) { err.textContent = "The PIN must be exactly 4 digits."; return; }
      if (p1 !== p2) { err.textContent = "The two PINs do not match."; return; }
      if (/^(\d)\1{3}$|^(1234|4321|0123|9876)$/.test(p1)) { err.textContent = "Pick a less obvious PIN."; return; }
      err.textContent = "Setting up\u2026"; var s = rnd(16);
      crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]).then(function (k) { dek = k; D = blank(); D.pin = p1; /* PIN kept only inside the encrypted data */
        return kek(a, s, ITER).then(function (pk) { return wrap(pk, dek); }).then(function (w) { return sealData(D, dek).then(function (x) { return kvPut("vault", { v: 2, kdf: "PBKDF2-SHA256", salt: Array.from(s), iter: ITER, pw: w, iv: x.iv, ct: x.ct }); }); });
      }).then(function () { return pinArm(p1); }).then(start).catch(function (er) { err.textContent = "Setup failed: " + er.message; });
    };
  }
  /* v2.0m-ei: the password exactly as given first. Only if that is wrong: the same text without spaces at the start / end, and in the standard
     Unicode form (a saved / autofilled copy can carry a trailing space or a different apostrophe encoding). Each try must still open the ledger. */
  function glOpenAny(v, pw) {
    var tries = [pw], add = function (x) { if (x && tries.indexOf(x) < 0) tries.push(x); };
    add(String(pw).trim()); try { add(String(pw).normalize("NFC")); add(String(pw).normalize("NFC").trim()); } catch (e) {}
    var i = 0;
    function next() { var p = tries[i++]; return openWithPassword(v, p).then(function (r) { if (r && p !== pw) r.pw = p; return r; }, function (er) { if (er && er.name === "OperationError" && i < tries.length) return next(); throw er; }); }
    return next();
  }
  function pwScreen(msg) {
    /* v2.0m-ei (Matthew 12/16): his saved (autofilled) password failed every morning while the same password typed by hand worked. v2.0m-gl
       had turned this box into a "one-time code" box with no username, read-only until touched, so iOS could not match the saved Goal password
       to it: Safari offered a code or another saved PCS password (God mode, same site) instead. Now it is a normal sign-in pair: a fixed username
       "Monthly Goal ledger" (autocomplete=username) + the password box (autocomplete=current-password), so Safari saves and fills the Goal
       password under its own name, and the box reads what is really in it when Unlock / Go is pressed. The same password is still required. */
    var err = shell('<form id="gl-f-unlock" action="#" autocomplete="on"><p class="fine">Password needed once a day (resets at 4 AM).</p>' +
      '<input type="text" id="gl-user" name="username" autocomplete="username" value="Monthly Goal ledger" readonly tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">' +
      '<p><input type="password" id="gl-pw" name="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Ledger password" style="width:100%" autofocus></p><button class="btn" type="submit">Unlock</button></form>', msg);
    lockWire(document.getElementById("gl-f-unlock"), document.getElementById("gl-pw"));
    document.getElementById("gl-f-unlock").onsubmit = function (e) { e.preventDefault(); if (lockBusy) return; var pwIn = val("gl-pw"); /* v2.0m-de: keep the password as it was when Unlock was pressed */
      if (!pwIn && !e.__glRetry) { /* v2.0m-ei: iOS can commit an autofilled value a moment after Go / Unlock: look once more */
        var fm = this; setTimeout(function () { if (lockBusy) return; var ev = new Event("submit", { cancelable: true }); ev.__glRetry = true; if (fm.onsubmit) fm.onsubmit(ev); }, 150); return; }
      if (!pwIn) { err.textContent = "Type your password."; return; } lockBusy = true; err.textContent = "Unlocking\u2026";
      var opened = false;
      kvGet("vault").then(function (v) { SY.pw = pwIn; return glOpenAny(v, pwIn); }).then(function (r) { if (r.pw) { pwIn = r.pw; SY.pw = r.pw; } return r; }).then(function (r) { opened = true; dek = r.key; D = r.d; return D.pin ? pinArm(D.pin).catch(function () { return null; }) : null; }) /* v2.0m-de: the PIN copy is only a convenience; if saving it fails the password still opened the ledger */
        .then(start).catch(function (er) { lockBusy = false;
          if (opened) { SY.pw = pwIn; try { paint(); } catch (e2) {} if (app && document.getElementById("gl-top")) return; err.textContent = "Could not open the ledger. Try again."; return; } /* v2.0m-de: the password was right; a later step failed */
          if (!(er && er.name === "OperationError")) { err.textContent = "Could not read the ledger on this device. Try again."; return; }
          SY.pw = ""; err.textContent = "Wrong password."; var x = document.getElementById("gl-pw"); if (x) { x.value = ""; x.focus(); } }); };
  }
  function pinScreen(p, msg) {
    var left = PIN_TRIES - (p.fails || 0), hrs = Math.max(0, Math.round((p.exp - Date.now()) / 360000) / 10);
    var err = shell('<form id="gl-f-pin"><p class="fine">Enter your PIN (' + hrs + ' h left before the password is needed again).</p><p><input type="password" id="gl-pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="PIN" style="width:100%;font-size:28px;text-align:center;letter-spacing:8px"></p>' +
      '<button class="btn" type="submit">Unlock</button> <button class="btn ghost" type="button" id="gl-b-usepw">Use password</button></form>', msg || (left < PIN_TRIES ? left + " tries left" : ""));
    document.getElementById("gl-b-usepw").onclick = function () { pwScreen(); };
    var pinEl = document.getElementById("gl-pin"), pinFm = document.getElementById("gl-f-pin"); lockWire(pinFm, pinEl);
    if (pinEl) kpShow(pinEl); /* pad is up before any focus; do not focus the PIN box */
    pinEl.addEventListener("input", function () { pinEl.value = pinEl.value.replace(/\D/g, "").slice(0, 4); if (pinEl.value.length === 4) lockSubmit(pinFm); }); /* v76d: 4th digit unlocks */
    pinFm.onsubmit = function (e) { e.preventDefault(); if (lockBusy) return; var pin = val("gl-pin"); if (!/^\d{4}$/.test(pin)) { err.textContent = "4 digits."; return; } lockBusy = true;
      err.textContent = "Unlocking\u2026";
      pinValid().then(function (cur) { if (!cur) return pwScreen("PIN window ended. Enter your password.");
        return kek(pin, new Uint8Array(cur.salt), cur.iter).then(function (k) { return unwrap(k, cur); })
          .then(function (key) { return kvGet("vault").then(function (v) { return openData(v, key); }).then(function (d) { dek = key; D = d; cur.fails = 0; return kvPut("pin", cur); }).then(start); },
            function () { cur.fails = (cur.fails || 0) + 1;
              if (cur.fails >= PIN_TRIES) return kvDel("pin").then(function () { pwScreen("5 wrong PINs: the PIN is off until you enter your password."); });
              return kvPut("pin", cur).then(function () { pinScreen(cur, "Wrong PIN. " + (PIN_TRIES - cur.fails) + " tries left."); }); }); });
    };
  }
  function val(id) { return document.getElementById(id).value; }
  function lockScreen(first, msg) { lockNow(msg); } /* kept for callers */
  /* v76b: once-a-day snapshot of today's goal */
  function snapToday(force) { var s = D.settings = D.settings || {}, t = today(); if (!force && s.daySnap && s.daySnap.date === t) return false; var c = calc(t);
    if (c.dailyAuto == null || c.offToday) return false; s.daySnap = { date: t, goal: c.dailyAuto, weekly: c.weekGoal, weekBeforeToday: r2(c.wBefore), daysLeft: c.dLeft, sunWork: !!c.sunWork, typed: !!c.typedToday, at: Date.now(), recalc: !!force }; return true; }
  /* v76j one-time (Matthew 10/17: Saturday showed 2 days left / $55.14 with Sunday off): a stale Days left box was saved as a typed
     "2" when another goal changed. Clear any typed Days left once, and refigure today's fixed goal if it used a different day count. */
  function fix76j() { var s = D.settings = D.settings || {}; if (s.fix76j) return false; s.fix76j = 1; var t = today();
    s.daysLeft = null; s.daysLeftSet = null;
    var c = calc(t); if (s.daySnap && s.daySnap.date === t && s.daySnap.daysLeft !== c.dLeft) { if (c.offToday) delete s.daySnap; else snapToday(true); }
    return true; }
  function start() { /* v75x (Matthew): good PIN/password unlock closes the 9-key pad and the iPad keyboard */ try { kpClose(); var pe = document.getElementById("gl-pin"); if (pe) { pe.blur(); pe.value = ""; pe.style.display = "none"; } if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {} lockBusy = false; lastAct = Date.now(); var fixed = 0; try { fixed = migrate(); } catch (e) {} try { if (fix76j()) fixed = 1; } catch (e) {} if (snapToday()) fixed = 1; paint(); if (fixed) save(true); if (GS && !SY.at) kvSync().then(function (st) { if (st.at) { SY.at = st.at; syncLine(); } }); syncSoon(0); /* v76g: pull + merge + push on every unlock (first v76g unlock uploads the iPad vault) */ }
  ["click", "keydown", "touchstart", "input"].forEach(function (t) { document.addEventListener(t, function () { lastAct = Date.now(); }, true); });
  setInterval(function () { if (app && dek && Date.now() - lastAct > LOCK_MS) lockNow("Locked after 5 quiet minutes."); }, 15000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) lastAct = Math.min(lastAct, Date.now()); else if (app && dek && Date.now() - lastAct > LOCK_MS) lockNow("Locked."); });

  /* ---------- math (same rules as the Monthly Goal tracker) ---------- */
  function today() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); }
  function addDays(ymd, n) { return new Date(Date.parse(ymd + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10); }
  function goal(v) { return Number(v) > 0 ? Number(v) : null; }
  function sub(a, b) { return a == null || b == null ? null : a - b; }
  /* Monday-start weeks left in this month, counting the current one */
  /* v75z: this week counts as 1; each later Mon-Sun week counts by its working days (Mon-Sat) inside this month / 6 */
  /* v76a: whole weeks - this week + every later Monday inside this month (Oct 14 2026 -> 12, 19, 26 = 3) */
  function weeksLeft(t, wk0) { var n = 1, d = addDays(wk0, 7), m = t.slice(0, 7); while (d.slice(0, 7) === m) { n++; d = addDays(d, 7); } return n; }
  function ceilC(n) { return n == null ? null : Math.ceil(Math.round(n * 1000) / 10) / 100; }
  /* v76e: Mon-Sat work days left in the month, today included; a Sunday counts only when sunOK(date) says so (Oct 14 2026 -> 15) */
  function isSun(d) { return new Date(d + "T12:00:00Z").getUTCDay() === 0; }
  function monthDaysLeft(t, sunOK) { var n = 0, d = t; while (d.slice(0, 7) === t.slice(0, 7)) { if (!isSun(d) || (sunOK && sunOK(d))) n++; d = addDays(d, 1); } return Math.max(1, n); }
  function calc(t) {
    t = t || today(); var s = D.settings || {}, dow = (new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7, wk0 = addDays(t, -dow), yday = addDays(t, -1);
    var y = t.slice(0, 4), m = t.slice(0, 7), m1 = m + "-01", sum = {};
    function add(k, v) { sum[k] = (sum[k] || 0) + v; }
    var wkS = wk0 < m1 ? m1 : wk0; /* v76e: a week that started last month only counts this month's days */
    var LIST = Object.keys(D.entries).map(function (k) { return D.entries[k]; }).concat(derived(t)); /* v75y: set adjustments are virtual */
    LIST.forEach(function (e) { var d = String(e.date || ""), a = Number(e.amount) || 0, l = e.line;
      var adj = e.type === "adjustment", inW = d >= wkS && d <= t && (!adj || e.scope === "w"), inD = d === t && !adj; /* v75q: month/year adjustments never touch Today or the week */
      var bm = d < m1 || (adj && e.scope === "y"), bw = d < wkS || (adj && (e.scope === "y" || e.scope === "m")); /* v75s: older adjustments count by date too */ /* v75r: income before this month / before this week */
      if (d.slice(0, 4) === y && bm) add("yb:" + l, a); if (d.slice(0, 7) === m && bw && !(adj && e.scope === "y")) add("mb:" + l, a);
      if (d.slice(0, 4) === y) add("y:" + l, a); if (d.slice(0, 7) === m) add("m:" + l, a); if (inW) add("w:" + l, a); if (inD) add("d:" + l, a); if (d === yday && !adj) add("y1:" + l, a);
      if (e.tip) { if (d.slice(0, 4) === y) add("y:tip:" + l, a); if (d.slice(0, 7) === m) add("m:tip:" + l, a); if (inW) add("w:tip:" + l, a); if (inD) add("d:tip:" + l, a); } });
    function g(sc, l) { return sum[sc + ":" + l] || 0; }
    function inc(sc) { return LINES.reduce(function (a, l) { return a + g(sc, l[0]); }, 0); }
    /* v75r cascade: year (typed) -> month -> week -> today; each derived goal is auto unless overridden */
    var yearGoal = goal(s.year), mLeft = 12 - Number(t.slice(5, 7)) + 1, wLeft = weeksLeft(t, wk0);
    var monthAuto = yearGoal == null ? null : Math.max(0, (yearGoal - inc("yb")) / mLeft), monthOv = goal(s.monthOv), monthGoal = monthOv != null ? monthOv : monthAuto;
    var weekRaw = monthGoal == null ? null : Math.max(0, (monthGoal - inc("mb")) / wLeft), wRound = goal(s.weekRound), weekAuto = weekRaw == null ? null : wRound ? Math.ceil(r2(weekRaw) / wRound) * wRound : r2(weekRaw), weekOv = goal(s.weekOv), weekGoal = weekOv != null ? weekOv : weekAuto;
    var dTyped = goal(s.daysLeft), dSet = String(s.daysLeftSet || "");
    var passed = dSet && dSet <= t ? Math.round((Date.parse(t + "T12:00:00Z") - Date.parse(dSet + "T12:00:00Z")) / 86400000) : 0;
    var sun = addDays(wk0, 6), sunInc = 0; LIST.forEach(function (e) { if (e.date === sun && e.type !== "adjustment" && e.line !== "exp") sunInc += Number(e.amount) || 0; });
    var sunWork = s.workSunDate === sun || sunInc > 0; /* v76e: Sunday = catch-up day, counts only if switched on for this Sunday or income is logged on it */
    var typedToday = dTyped != null && dSet === t, offToday = dow === 6 && !sunWork && !typedToday; /* v76j: Sunday off (default) = a day off, today's goal $0 */
    var autoD = offToday ? 0 : 1; if (dow !== 6) { autoD = 0; for (var q = t; q <= sun; q = addDays(q, 1)) { if (q.slice(0, 7) === m && (q !== sun || sunWork)) autoD++; } autoD = Math.max(1, autoD); } /* Mon-Sat left this week inside this month, today included (+ Sunday if working it); a partial last week only counts its own days */
    var dLeft = typedToday ? Math.max(1, dTyped) : autoD; void passed; /* v76j: work week = Mon-Sat (6 days); Working Sunday ON for this week = 7 */
    var before = inc("w") - inc("d"), dailyAuto = weekGoal == null || dLeft == null ? null : (offToday || !(dLeft > 0) ? 0 : ceilC(Math.max(0, (weekGoal - before) / dLeft))), dayOv = s.dayOvDate === t ? goal(s.dayOv) : null, snap = s.daySnap && s.daySnap.date === t ? s.daySnap : null, daily = dayOv != null ? dayOv : snap ? snap.goal : dailyAuto; /* v76b: fixed for the day */
    var uberG = goal(s.uber), uberDaily = uberG == null || dLeft == null ? null : offToday || !(dLeft > 0) ? 0 : (uberG - (g("w", "uber") - g("d", "uber"))) / dLeft;
    var mBeforeToday = inc("m") - inc("d"), mdLeft = monthDaysLeft(t, function (d) { return d === sun && sunWork; }), monthRemBefore = monthGoal == null ? null : monthGoal - mBeforeToday, monthPace = monthRemBefore == null ? null : r2(Math.max(0, monthRemBefore) / mdLeft);
    return { wkS: wkS, sun: sun, sunWork: sunWork, sunOn: s.workSunDate === sun, sunInc: sunInc, offToday: offToday, typedToday: typedToday, dow: dow, weekRaw: weekRaw, wRound: wRound, autoD: autoD, mBeforeToday: mBeforeToday, mdLeft: mdLeft, monthRemBefore: monthRemBefore, monthPace: monthPace, weekRemBefore: weekGoal == null ? null : weekGoal - before, monthAuto: monthAuto, monthOv: monthOv, weekAuto: weekAuto, weekOv: weekOv, dailyAuto: dailyAuto, dayOv: dayOv, mLeft: mLeft, wLeft: wLeft, yBefore: inc("yb"), mBefore: inc("mb"), wBefore: before, t: t, wk0: wk0, g: g, inc: inc, weekGoal: weekGoal, dLeft: dLeft, daily: daily, snap: snap, dayGross: inc("d"), expD: g("d", "exp"),
      todayRem: sub(daily, inc("d")), weekTotal: inc("w"), weekRem: sub(weekGoal, inc("w")), expW: g("w", "exp"),
      monthGoal: monthGoal, monthTotal: inc("m"), expM: g("m", "exp"), monthRem: sub(monthGoal, inc("m")),
      yearGoal: yearGoal, yearTotal: inc("y"), expY: g("y", "exp"), yearRem: sub(yearGoal, inc("y")), uberG: uberG, uberDaily: uberDaily, uberRem: sub(uberG, g("w", "uber")) };
  }


  /* ---------- v75y: Adjustments = SET values (deterministic). ----------
     Per source D.adj[key] = { y, yThru, m, mThru, mMonth }. "YTD entered" SETS the source's total Jan 1 .. yThru (yesterday when applied);
     "Month to date" SETS this month's total 1st .. mThru. Nothing is ever added on top: each Apply REPLACES the earlier value.
     The adjustment amounts are worked out live from those set values minus the real entries in the same dates, so a past entry
     added later inside those dates does not double count. Entries after the "through" date (today's tape) add on top. */
  var ADJ = [["uber", "Uber", false], ["lyft", "Lyft", false], ["pcs", "PCS (rides)", false], ["pcs", "PCS tips", true], ["ofc", "Officiating", false], ["va", "VA", false], ["cash", "Cash", false], ["oth", "Other", false]];
  function akey(r) { return r[0] + (r[2] ? ":tip" : ""); }
  function inRow(e, r) { return e.line === r[0] && !!e.tip === !!r[2]; }
  function r2(n) { return Math.round(n * 100) / 100; }
  /* virtual adjustment entries for calc(); t = today */
  function derived(t) { var out = [], A = D.adj || {}, y = t.slice(0, 4), m = t.slice(0, 7), m1 = m + "-01", y1 = y + "-01-01";
    var YS0 = D.yearStart, ysOn = !!(YS0 && String(YS0.thru || "").slice(0, 4) === y);
    /* Per-source YTD still applies with no yearStart. With yearStart, a later set (yThru on/after YS.thru, or applied after YS.at) overrides that source only. s.y === 0 is a real set. */
    function yOn(s) { if (!s || s.y == null || String(s.yThru || "").slice(0, 4) !== y) return false; if (!ysOn) return true;
      if (String(s.yThru || "") >= String(YS0.thru || "")) return true; if (s.at != null && YS0.at != null && Number(s.at) > Number(YS0.at)) return true; return false; }
    ADJ.forEach(function (r) { var s = A[akey(r)]; if (!s) return;
      var Y = yOn(s) ? Number(s.y) : null, M = s.m != null && s.mMonth === m && !s.migrated ? Number(s.m) : null; /* v76a: a migrated month set mixed old YEAR adjustments dated this month into October - ignore it (year total unchanged, since the year set still covers it) */ if (Y == null && M == null) return;
      var eY = 0, eM = 0; Object.keys(D.entries).forEach(function (k) { var e = D.entries[k], d = String(e.date || ""); if (e.type === "adjustment" || !inRow(e, r)) return; var a = Number(e.amount) || 0;
        if (Y != null && d.slice(0, 4) === y && d <= s.yThru) eY += a; if (M != null && d.slice(0, 7) === m && d <= s.mThru) eM += a; });
      var mAdj = M != null ? r2(M - eM) : 0, yAdj = Y != null ? r2(Y - eY - (M != null && m1 <= s.yThru ? mAdj : 0)) : 0;
      if (yAdj) out.push({ date: y1, line: r[0], amount: yAdj, tip: r[2] || undefined, type: "adjustment", scope: "y", virtual: true });
      if (mAdj) out.push({ date: m1, line: r[0], amount: mAdj, tip: r[2] || undefined, type: "adjustment", scope: "m", virtual: true });
      s._calc = { eY: r2(eY), eM: r2(eM), yAdj: yAdj, mAdj: mAdj }; });
    var YS = D.yearStart; if (YS && String(YS.thru || "").slice(0, 4) === y) { var sp = YS.split || {}, rest = Number(YS.amount) || 0, per = {};
      ADJ.forEach(function (r) { per[akey(r)] = 0; });
      Object.keys(D.entries).forEach(function (k) { var e = D.entries[k], d = String(e.date || ""); if (e.type === "adjustment" || e.line === "exp" || d.slice(0, 4) !== y || d > YS.thru) return; var kk = e.line + (e.tip ? ":tip" : ""); per[kk] = (per[kk] || 0) + (Number(e.amount) || 0); });
      out.forEach(function (e) { if (e.scope === "m" && e.date <= YS.thru) { var kk = e.line + (e.tip ? ":tip" : ""); per[kk] = (per[kk] || 0) + e.amount; } }); /* month sets dated inside the start amount */
      var adjOut = {}; Object.keys(per).forEach(function (kk) { if (sp[kk] != null) { adjOut[kk] = Number(sp[kk]) - per[kk]; rest -= Number(sp[kk]); } else rest -= per[kk]; });
      adjOut.oth = (adjOut.oth || 0) + rest; /* anything not split out sits on Other so the year total is exactly the typed amount */
      Object.keys(adjOut).forEach(function (kk) { var a = r2(adjOut[kk]), pp = kk.split(":"); if (a) out.push({ date: y + "-01-01", line: pp[0], amount: a, tip: pp[1] ? true : undefined, type: "adjustment", scope: "y", virtual: true, ys: true }); });
      /* Keep yearStart ys amounts intact (Other and untouched sources stay put). Net each overridden source's ys out of its own yAdj so it lands at exactly s.y through yThru. */
      ADJ.forEach(function (r) { var s = A[akey(r)]; if (!yOn(s)) return; var ysAdj = 0, hit = -1, i, e;
        for (i = 0; i < out.length; i++) { e = out[i]; if (e.scope !== "y" || e.line !== r[0] || !!e.tip !== !!r[2]) continue; if (e.ys) ysAdj += Number(e.amount) || 0; else if (e.virtual) hit = i; }
        if (!ysAdj) return; ysAdj = r2(ysAdj);
        if (hit >= 0) { out[hit].amount = r2(out[hit].amount - ysAdj); if (!out[hit].amount) out.splice(hit, 1); }
        else { var net = r2(-ysAdj); if (net) out.push({ date: y1, line: r[0], amount: net, tip: r[2] || undefined, type: "adjustment", scope: "y", virtual: true }); } }); }
    return out; }
  function ytdTotal(c, r) { return r[2] ? c.g("y", "tip:" + r[0]) : c.g("y", r[0]) - (r[0] === "pcs" ? c.g("y", "tip:pcs") : 0); }
  function mtd(c, r) { return r[2] ? c.g("m", "tip:" + r[0]) : c.g("m", r[0]) - (r[0] === "pcs" ? c.g("m", "tip:pcs") : 0); }
  /* one-time migration of the old added-on adjustment entries into set values that keep today's totals exactly */
  function migrate(t) { t = t || today(); if (D.adjV === "75y") return 0; D.adj = D.adj || {}; var yday = addDays(t, -1), y = t.slice(0, 4), m = t.slice(0, 7), log = {}, ch = 0;
    ADJ.forEach(function (r) { var ks = Object.keys(D.entries).filter(function (k) { var e = D.entries[k]; return e.type === "adjustment" && inRow(e, r); }); if (!ks.length) return;
      var Y = 0, M = 0, hasM = false, oldY = 0, oldM = 0;
      Object.keys(D.entries).forEach(function (k) { var e = D.entries[k], d = String(e.date || ""), a = Number(e.amount) || 0; if (!inRow(e, r) || d.slice(0, 4) !== y) return;
        if (e.type === "adjustment") { Y += a; if (d.slice(0, 7) === m && e.scope !== "y") { M += a; hasM = true; oldM += a; } else oldY += a; }
        else if (d <= yday) { Y += a; if (d.slice(0, 7) === m) M += a; } });
      D.adj[akey(r)] = { y: r2(Y), yThru: yday, m: hasM ? r2(M) : null, mThru: hasM ? yday : null, mMonth: hasM ? m : null, at: Date.now(), migrated: true };
      log[akey(r)] = { name: r[1], ytd: r2(Y), mtd: hasM ? r2(M) : null, oldYearAdj: r2(oldY), oldMonthAdj: r2(oldM), count: ks.length };
      ks.forEach(function (k) { delete D.entries[k]; }); ch++; });
    D.adjV = "75y"; if (ch) D.adjMig = { at: t, rows: log }; return ch || 1; }
  /* v76f: Start year fresh - year total = real logged entries only (month-to-date sets stay, so the month is unchanged) */
  function startFresh(t) { t = t || today(); var A = D.adj = D.adj || {}, bk = { at: t, when: Date.now(), sets: {}, entries: {} }, n = 0;
    Object.keys(A).forEach(function (k) { var s = A[k]; if (s && (s.y != null || s.yThru != null)) { bk.sets[k] = { y: s.y, yThru: s.yThru }; s.y = null; s.yThru = null; n++; } });
    Object.keys(D.entries).forEach(function (k) { var e = D.entries[k]; if (e.type === "adjustment" && e.scope === "y") { bk.entries[k] = e; delete D.entries[k]; n++; } });
    if (D.yearStart) { bk.yearStart = D.yearStart; delete D.yearStart; n++; } D.yearBackup = bk; return n; }
  function setYearTotal(amount, split, t) { t = t || today(); var prev = D.yearStart || null; startFresh(t); D.yearBackup.yearStart = prev;
    D.yearStart = { amount: r2(amount), thru: addDays(t, -1), split: split || {}, at: Date.now() }; return true; }
  function restoreYear() { var bk = D.yearBackup; if (!bk) return 0; var A = D.adj = D.adj || {}, n = 0; if (bk.yearStart) D.yearStart = bk.yearStart; else delete D.yearStart;
    Object.keys(bk.sets || {}).forEach(function (k) { var s = A[k] = A[k] || {}; s.y = bk.sets[k].y; s.yThru = bk.sets[k].yThru; n++; });
    Object.keys(bk.entries || {}).forEach(function (k) { D.entries[k] = bk.entries[k]; n++; }); delete D.yearBackup; return n || 1; }
  /* Apply: inputs [{y,m}] per ADJ row (blank = leave alone). Returns {ok, bad:[names]} ; nothing is applied if any row has month > year */
  function applySets(inputs, t) { t = t || today(); D.adj = D.adj || {}; var yday = addDays(t, -1), m = t.slice(0, 7), bad = [], n = 0;
    ADJ.forEach(function (r, i) { var o = inputs[i] || {}, s = D.adj[akey(r)] || {}; if (o.y == null && o.m == null) return;
      var Y = o.y != null ? o.y : (String(s.yThru || "").slice(0, 4) === t.slice(0, 4) ? s.y : null), M = o.m != null ? o.m : (s.mMonth === m ? s.m : null);
      if (Y != null && M != null && M > Y + 0.005) bad.push(r[1] + " (month " + $m(M, true) + " is more than year " + $m(Y, true) + ")"); });
    if (bad.length) return { ok: false, bad: bad };
    ADJ.forEach(function (r, i) { var o = inputs[i] || {}, k = akey(r), s = D.adj[k] = D.adj[k] || {};
      if (o.y != null) { s.y = r2(o.y); s.yThru = yday; n++; } if (o.m != null) { s.m = r2(o.m); s.mThru = yday; s.mMonth = m; n++; } if (n) { s.at = Date.now(); delete s.migrated; } });
    return { ok: true, n: n }; }
  function updYtd(c) { ADJ.forEach(function (r, i) { var el = document.getElementById("gl-adj-t" + i); if (el) el.value = $m(ytdTotal(c, r), true); }); }
  function fmtD(d) { return d ? Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10)) : ""; }
  /* v76b: every entry Mon..yesterday, so an extra past entry is easy to find */
  function WEEKCHK(c) { var ks = Object.keys(D.entries).filter(function (k) { var e = D.entries[k], d = String(e.date || ""); return e.type !== "adjustment" && e.line !== "exp" && d >= c.wkS && d < c.t; }).sort(function (a, b) { var x = D.entries[a], y = D.entries[b]; return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.at || 0) - (y.at || 0); });
    var tot = 0, rows = ks.map(function (k) { var e = D.entries[k]; tot += Number(e.amount) || 0; return "<tr><td>" + esc(fmtD(e.date)) + "</td><td>" + esc(name(e.line)) + (e.tip ? " tip" : "") + '</td><td class="r">' + $m(Number(e.amount), true) + "</td><td>" + esc(e.source || "") + (e.at ? " \u00b7 added " + esc(new Date(e.at).toLocaleString("en-US", { timeZone: "America/Chicago", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })) : "") + "</td><td>" + esc(e.note || "") + '</td><td><button type="button" class="btn ghost" data-pastdel="' + esc(k) + '">Undo</button></td></tr>'; }).join("");
    return '<details class="card" id="gl-wk"><summary><b class="t">Week check</b> <span class="fine">every entry this week before today: ' + $m(tot, true) + "</span></summary>" + (rows ? '<table><tr class="fine"><th style="text-align:left">Date</th><th style="text-align:left">Source</th><th class="r">Amount</th><th style="text-align:left">Added</th><th style="text-align:left">Note</th><th></th></tr>' + rows + "</table>" : '<p class="fine">Nothing yet this week.</p>') + "</details>"; }
  function ADJHTML(c) { var open = paint.adjOpen ? " open" : "", A = D.adj || {}, m = c.t.slice(0, 7), yr = c.t.slice(0, 4);
    function inp(i, k, ph) { return '<td><input id="gl-adj-' + k + i + '" type="text" inputmode="decimal" autocomplete="off" placeholder="' + esc(ph || "") + '" style="width:110px;background:#fff;color:#000"></td>'; }
    var warn = ADJ.filter(function (r) { return mtd(c, r) > ytdTotal(c, r) + 0.005; }).map(function (r) { return r[1]; });
    var h = '<details class="card" id="gl-adj"' + open + '><summary><b class="t">Adjustments</b> <span class="fine">set your real to-date totals</span></summary>' +
      '<p class="fine">Type your real totals <b>through yesterday</b>. Each number you Apply <b>replaces</b> the one before it (it never adds on top). Blank = leave it as it is. Month to date has to be the same as or less than YTD. Today\u2019s entries add on top. YTD total (green) is everything this year.</p>' +
      (warn.length ? '<p class="err">Month is more than Year for: ' + esc(warn.join(", ")) + '. Check the list below and Undo the entry that does not belong.</p>' : "") +
      '<table><tr class="fine"><th style="text-align:left">Source</th><th>YTD entered</th><th>YTD total</th><th>Month to date</th></tr>' +
      ADJ.map(function (r, i) { var s = A[akey(r)] || {}; return "<tr><td>" + esc(r[1]) + "</td>" + inp(i, "y", s.y != null && String(s.yThru || "").slice(0, 4) === yr ? "set " + $m(s.y, true) : "") + '<td><input id="gl-adj-t' + i + '" type="text" readonly tabindex="-1" aria-label="YTD total" value="' + esc($m(ytdTotal(c, r), true)) + '" style="width:120px;background:#163a16;color:#7ee08f;border-color:#3fae5a;font-weight:800"></td>' + inp(i, "m", s.m != null && s.mMonth === m ? "set " + $m(s.m, true) : "") + "</tr>"; }).join("") + "</table>" +
      '<button class="btn" id="gl-b-adj" type="button">Apply adjustments</button> <span class="fine" id="gl-adj-msg"></span>' +
      '<div style="margin-top:14px;padding:12px;border:2px solid #3fae5a;border-radius:12px;background:#eaf7ec;color:#0b2a12"><b style="font-size:18px">Set year total</b><p style="margin:6px 0;color:#0b2a12">Type your real ' + yr + ' income through yesterday (' + esc(fmtD(addDays(c.t, -1))) + '), for example your Gridwise total. It replaces every typed YTD number. Entries through yesterday are already inside it; entries from today on add on top. Week, month and today stay the same.' +
      (D.yearStart && String(D.yearStart.thru).slice(0, 4) === yr ? '<br><b>Now set: ' + $m(D.yearStart.amount, true) + ' year to date through ' + esc(fmtD(D.yearStart.thru)) + '</b>' : "") + '</p>' +
      '<label style="color:#0b2a12;font-weight:700">Year total <input id="gl-ys-amt" type="text" inputmode="decimal" autocomplete="off" style="width:150px;background:#fff;color:#000;font-size:20px"></label>' +
      '<details style="margin:8px 0"><summary style="color:#0b2a12">Split by source (optional)</summary><p class="fine" style="color:#0b2a12">Blank sources go into Other.</p>' + ADJ.map(function (r, i) { return '<label style="display:inline-block;margin:4px 10px 4px 0;color:#0b2a12">' + esc(r[1]) + ' <input id="gl-ys-' + i + '" type="text" inputmode="decimal" autocomplete="off" style="width:110px;background:#fff;color:#000"></label>'; }).join("") + '</details>' +
      '<button class="btn" id="gl-b-ys" type="button" style="font-size:20px;padding:14px 26px;min-height:56px;background:#1f8a3b;color:#fff">Set year total</button></div>' +
      '<div style="margin-top:14px;padding:12px;border:2px solid #3fae5a;border-radius:12px;background:#eaf7ec;color:#0b2a12"><b style="font-size:18px">Start the year fresh</b><p style="margin:6px 0;color:#0b2a12">Clears every typed YTD number for all sources. Your year total becomes only the rides, tips and income you\u2019ve logged. This week, this month and today stay exactly the same.</p>' +
      '<button class="btn" id="gl-b-fresh" type="button" style="font-size:20px;padding:14px 26px;min-height:56px;background:#1f8a3b;color:#fff">Start year fresh</button>' +
      (D.yearBackup ? ' <button class="btn ghost" id="gl-b-restore" type="button" style="font-size:18px;padding:12px 20px;min-height:52px;color:#0b2a12">Restore previous year totals</button><span class="fine" style="color:#0b2a12"> (saved ' + esc(fmtD(D.yearBackup.at)) + ')</span>' : "") + '</div>';
    /* Adjustments list: every set value with its math, plus past entries, each with Undo */
    var rows = []; ADJ.forEach(function (r) { var k = akey(r), s = A[k], x = s && s._calc; if (!s || !x) return;
      if (s.y != null && String(s.yThru || "").slice(0, 4) === yr) rows.push('<tr class="b"><td>' + esc(r[1]) + '</td><td>Year to date through ' + fmtD(s.yThru) + '</td><td class="r">' + $m(s.y, true) + '</td><td class="fine">entries ' + $m(x.eY, true) + (x.mAdj && s.m != null ? " + month adj. " + $m(x.mAdj, true) : "") + " + adjustment " + $m(x.yAdj, true) + '</td><td class="r"><button class="btn ghost" data-setdel="' + esc(k) + '|y">Undo</button></td></tr>');
      if (s.m != null && s.mMonth === m) rows.push('<tr class="b"><td>' + esc(r[1]) + '</td><td>Month to date through ' + fmtD(s.mThru) + '</td><td class="r">' + $m(s.m, true) + '</td><td class="fine">entries ' + $m(x.eM, true) + " + adjustment " + $m(x.mAdj, true) + '</td><td class="r"><button class="btn ghost" data-setdel="' + esc(k) + '|m">Undo</button></td></tr>'); });
    var past = Object.keys(D.entries).filter(function (k) { var e = D.entries[k], d = String(e.date || ""); return e.type !== "adjustment" && d < c.t && d.slice(0, 4) === yr && (d.slice(0, 7) === m || e.source === "manual"); })
      .sort(function (a, b) { var x = D.entries[a], y = D.entries[b]; return x.date < y.date ? 1 : x.date > y.date ? -1 : (y.at || 0) - (x.at || 0); }).slice(0, 150);
    h += '<p style="margin-top:10px"><b class="t">Adjustments list</b></p>' + (rows.length ? '<table><tr class="fine"><th style="text-align:left">Source</th><th style="text-align:left">Set</th><th class="r">Amount</th><th style="text-align:left">How it adds up</th><th></th></tr>' + rows.join("") + "</table>" : '<p class="fine">Nothing set yet.</p>');
    h += '<p style="margin-top:10px"><b class="t">Past entries</b> <span class="fine">this month, and any typed in by hand this year</span></p>' + (past.length ? '<table><tr class="fine"><th style="text-align:left">Date</th><th style="text-align:left">Source</th><th class="r">Amount</th><th style="text-align:left">Note</th><th></th></tr>' + past.map(function (k) { var e = D.entries[k];
        return '<tr class="b"><td>' + esc(fmtD(e.date)) + "</td><td>" + esc(name(e.line).replace(/ \(.*\)/, "") + (e.tip ? " tip" : "")) + '</td><td class="r">' + $m(Number(e.amount) || 0, true) + '</td><td class="fine">' + esc(e.note || e.source || "") + '</td><td class="r"><button class="btn ghost" data-pastdel="' + esc(k) + '">Undo</button></td></tr>'; }).join("") + "</table>" : '<p class="fine">None.</p>');
    if (D.adjMig && D.adjMig.rows) { var mr = D.adjMig.rows; h += '<p class="fine" style="margin-top:10px"><b>Moved from the old adjustments on ' + esc(fmtD(D.adjMig.at)) + ' (totals unchanged):</b><br>' + Object.keys(mr).map(function (k) { var x = mr[k];
      return esc(x.name) + ": YTD set " + $m(x.ytd, true) + (x.mtd != null ? ", month to date set " + $m(x.mtd, true) : "") + " (old year adjustments " + $m(x.oldYearAdj, true) + ", old month adjustments " + $m(x.oldMonthAdj, true) + ", " + x.count + " entries)"; }).join("<br>") + "</p>"; }
    return h + "</details>"; }
  function bindAdj() { var d = document.getElementById("gl-adj"); if (!d) return; d.ontoggle = function () { paint.adjOpen = d.open; };
    document.getElementById("gl-b-adj").onclick = function () { var bad = false, any = false;
      var inputs = ADJ.map(function (r, i) { var o = {}; ["y", "m"].forEach(function (k) { var el = document.getElementById("gl-adj-" + k + i), raw = el.value.trim(); if (!raw) return; var v = num(raw); if (v == null || v < 0) bad = true; else { o[k] = v; any = true; } }); return o; });
      var msg = document.getElementById("gl-adj-msg"); if (bad) { msg.textContent = "Check the numbers."; return; } if (!any) { msg.textContent = "Type a number first."; return; }
      var res = applySets(inputs); if (!res.ok) { msg.innerHTML = '<span class="err">Not applied. Month to date has to be the same as or less than YTD: ' + esc(res.bad.join("; ")) + "</span>"; return; }
      paint.adjOpen = true; paint(); save(); var mm = document.getElementById("gl-adj-msg"); if (mm) mm.textContent = "Set. Earlier numbers for those boxes were replaced."; };
    var yb = document.getElementById("gl-b-ys"); if (yb) yb.onclick = function () { var mm = document.getElementById("gl-adj-msg"), amt = num(document.getElementById("gl-ys-amt").value.trim()), sp = {}, tot = 0, bad = false;
      if (amt == null || amt < 0) { alert("Type your year total first."); return; }
      ADJ.forEach(function (r, i) { var raw = document.getElementById("gl-ys-" + i).value.trim(); if (!raw) return; var v = num(raw); if (v == null || v < 0) bad = true; else { sp[akey(r)] = v; tot += v; } });
      if (bad) { alert("Check the split numbers."); return; } if (tot > amt + 0.005) { alert("The split adds up to " + $m(tot, true) + ", more than the year total. Raise the year total or lower a source."); return; }
      if (!confirm("Set your year total to " + $m(amt, true) + " through yesterday? It replaces the old YTD numbers (they\u2019re saved so you can bring them back). Entries from today on add on top.")) return;
      setYearTotal(amt, sp); paint.adjOpen = true; paint(); save(); mm = document.getElementById("gl-adj-msg"); if (mm) mm.textContent = "Year total set."; };
    var fb = document.getElementById("gl-b-fresh"); if (fb) fb.onclick = function () { if (!confirm("Start the year fresh? Your year total will count only the entries you\u2019ve logged. Week, month and today stay the same, and your old YTD numbers are saved so you can bring them back anytime.")) return; startFresh(); paint.adjOpen = true; paint(); save(); var mm = document.getElementById("gl-adj-msg"); if (mm) mm.textContent = "Fresh start done. Year total now counts your logged entries."; };
    var rb = document.getElementById("gl-b-restore"); if (rb) rb.onclick = function () { if (!confirm("Bring back your previous YTD numbers?")) return; restoreYear(); paint.adjOpen = true; paint(); save(); var mm = document.getElementById("gl-adj-msg"); if (mm) mm.textContent = "Previous year totals are back."; };
    Array.prototype.forEach.call(document.querySelectorAll("#gl-adj [data-setdel]"), function (b) { b.onclick = function () { var p = b.getAttribute("data-setdel").split("|"), s = (D.adj || {})[p[0]]; if (!s || !confirm("Undo this set total?")) return;
      if (p[1] === "y") { s.y = null; s.yThru = null; } else { s.m = null; s.mThru = null; s.mMonth = null; } paint.adjOpen = true; paint(); save(); }; });
    Array.prototype.forEach.call(document.querySelectorAll("#gl-adj [data-pastdel], #gl-wk [data-pastdel]"), function (b) { b.onclick = function () { if (confirm("Undo this past entry?")) { delete D.entries[b.getAttribute("data-pastdel")]; paint.adjOpen = true; paint(); save(); } }; });
  }


  /* ---------- UI ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function $m(n, cents) { if (n == null || !isFinite(n)) return "\u2014"; var a = Math.abs(n).toLocaleString("en-US", cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }); return (n < 0 ? "-$" : "$") + a; }
  function left(n) { return n == null ? null : Math.max(0, n); }
  /* v76e: old 'Fuel & expenses' entries stay stored, are left out of every total, and are listed here so you can decide */
  function oldExp() { var n = 0, t = 0; Object.keys(D.entries).forEach(function (k) { var e = D.entries[k]; if (e.line === "exp" && e.type !== "adjustment") { n++; t += Math.abs(Number(e.amount) || 0); } }); return { n: n, total: Math.round(t * 100) / 100 }; }
  function oldExpNote() { var x = oldExp(); return x.n ? '<p class="fine">Old \u201cFuel &amp; expenses\u201d entries kept on file: ' + x.n + " (" + $m(x.total, true) + "). They stay out of every total. Say the word and they can move into Other as income.</p>" : ""; }
  function name(l) { var x = LINES.concat(EXP).filter(function (a) { return a[0] === l; })[0]; return x ? x[1] : l; }
  /* v76i (Matthew): Weekly goal tile shows what's earned this week = week income before today + today's daily total (live with Add / Undo) + a progress bar */
  function weekEarned(c) { var e = r2((Number(c.wBefore) || 0) + (Number(c.dayGross) || 0)), gl = c.weekGoal, has = gl != null && gl > 0, hit = has && e >= gl - 0.005;
    return { earned: e, goal: has ? gl : null, pct: has ? Math.min(100, Math.floor(e / gl * 100 + 1e-9)) : null, hit: hit, over: hit ? r2(e - gl) : 0 }; }
  function weekBar(c) { var w = weekEarned(c), h = '<div id="gl-wk-earned" style="margin-top:8px;background:#e8f7ea;border:2px solid #3fae5a;border-radius:10px;padding:8px;color:#0b3d17">' +
      '<div style="font-size:14px;font-weight:700;color:#0b3d17">Earned this week</div><div id="gl-wk-amt" style="font-size:22px;font-weight:900;color:#0b3d17">' + $m(w.earned, true) + '</div>';
    if (w.goal != null) h += '<div role="progressbar" aria-label="Progress toward the weekly goal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + w.pct + '" style="height:14px;background:#c8e6cc;border:1px solid #1f8a3b;border-radius:7px;overflow:hidden;margin:6px 0 4px"><div id="gl-wk-fill" style="height:100%;width:' + w.pct + '%;background:#1f8a3b"></div></div>' +
      '<div id="gl-wk-pct" style="font-size:15px;font-weight:800;color:#0b3d17">' + (w.hit ? "Goal hit" + (w.over >= 0.01 ? " \u00b7 " + $m(w.over, true) + " over" : "") : w.pct + "% of " + $m(w.goal, true)) + '</div>';
    return h + '</div>'; }
  function big(l, v, extra) { return '<div class="big"><div class="fine">' + l + '</div><div class="v">' + v + "</div>" + (extra || "") + "</div>"; }
  function row(l, v, gap) { return "<tr><td>" + l + '</td><td class="r"><b>' + v + "</b></td><td class=\"r " + (gap == null ? "" : gap >= 0 ? "pos" : "neg") + '">' + (gap == null ? "" : $m(gap)) + "</td></tr>"; }
  /* v76j: "1 day" / "2 days"; which week rule is in use */
  function dWord(n) { return n + (Number(n) === 1 ? " day" : " days"); }
  function wkWord(c) { return c.typedToday ? " (you typed it)" : c.sunWork ? " (Mon\u2013Sun, working Sunday)" : " (Mon\u2013Sat, Sunday off)"; }
  /* v75z: every number behind today's goal, in plain words */
  function howToday(c) { if (c.snap && c.dayOv == null) { var sn = c.snap; return '<p class="fine" id="gl-how"><b>How today\u2019s goal was figured</b> (' + (sn.recalc ? "recalculated" : "fixed this morning") + '): weekly ' + $m(sn.weekly, true) + " \u2212 week income before today " + $m(sn.weekBeforeToday, true) + " = " + $m(Math.max(0, sn.weekly - sn.weekBeforeToday), true) + " \u00f7 " + dWord(sn.daysLeft) + " left" + (sn.sunWork == null ? "" : wkWord({ typedToday: sn.typed, sunWork: sn.sunWork })) + " = today " + $m(sn.goal, true) + "." + (Math.abs(c.wBefore - sn.weekBeforeToday) >= 0.01 ? " Week income before today has changed to " + $m(c.wBefore, true) + " since then (an earlier day was edited); tap Recalculate today to use it." : "") + "</p>" + (sn.recalc ? howAll(c) : (c.monthGoal != null && c.mBefore > c.monthGoal ? howAll(c).replace(/^[\s\S]*?<\/p>/, "") : "")); } return howAll(c); }
  function howAll(c) { var mg = c.monthGoal, h = '<p class="fine" id="gl-how"><b>How today\u2019s goal was figured:</b> ';
    h += "Monthly goal " + $m(mg) + (c.monthOv != null ? " (you typed it)" : " (auto)") + " \u2212 October income before this week " + $m(c.mBefore) + " = " + $m(mg == null ? null : Math.max(0, mg - c.mBefore)) + " \u00f7 " + c.wLeft + " weeks left = " + $m(c.weekRaw, true) + (c.wRound ? ", rounded up to " + $m(c.weekAuto) : "") + " = weekly (auto)";
    if (c.weekOv != null) h += "; you typed weekly " + $m(c.weekOv) + ", so that is used";
    h += ". Weekly " + $m(c.weekGoal) + " \u2212 week income before today " + $m(c.wBefore, true) + " = " + $m(c.weekGoal == null ? null : Math.max(0, c.weekGoal - c.wBefore), true) + (c.offToday ? "; today is Sunday and Sunday is off this week, so today\u2019s goal is $0.00 (turn on Working Sunday to make the week remaining today\u2019s goal)" : " \u00f7 " + (c.dLeft == null ? "?" : dWord(c.dLeft)) + " left" + wkWord(c) + " = today " + $m(c.dailyAuto, true)) + (c.dayOv != null ? "; you typed today " + $m(c.dayOv, true) + ", so that is used" : "") + ".</p>";
    if (mg != null && c.mBefore > mg) h += '<p class="err">October income before this week (' + $m(c.mBefore) + ') is already more than the monthly goal, so the weekly auto shows $0. If that number looks too big, open Adjustments and check the list for an entry counted twice.</p>';
    return h; }
  /* Matthew's Goal page only. Fuel is not income and is not offered on a driver screen. */
  /* Local Central date and 24-hour time: 2026-11-08 08:55 CT is 11/8/26 and 0855. */
  function fuelWhen(ms) {
    var fmt;
    try { fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "2-digit", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); } catch (e) { return { date: "", time: "" }; }
    var g = {};
    fmt.formatToParts(new Date(ms)).forEach(function (p) { if (p.type !== "literal") g[p.type] = p.value; });
    var hour = String(g.hour || "").replace(/\D/g, ""), minute = String(g.minute || "").replace(/\D/g, "");
    if (hour.length === 1) hour = "0" + hour;
    if (hour === "24") hour = "00";
    if (minute.length === 1) minute = "0" + minute;
    return { date: String(Number(g.month)) + "/" + String(Number(g.day)) + "/" + String(g.year || ""), time: hour + minute };
  }
  var FUEL_OWNER_EMAIL = "mwragge78@gmail.com";
  function fuelForMatthew() {
    try {
      var k = JSON.parse(localStorage.getItem("pcs-god-keep-v1") || "null");
      return !!(k && String(k.email || "").trim().toLowerCase() === FUEL_OWNER_EMAIL);
    } catch (e) { return false; }
  }
  function fuelSeedOdo(book) {
    var seed = book && book.seed;
    return seed && isFinite(+seed.odo) ? Math.round(+seed.odo) : null;
  }
  function fuelRows(book) {
    var f = book || {}, rows = [];
    Object.keys(f).forEach(function (k) { if (k.indexOf("log_") === 0 && f[k] && typeof f[k] === "object") rows.push(Object.assign({ id: k }, f[k])); });
    rows.sort(function (a, b) { return (Math.round(Number(a.odo)) || 0) - (Math.round(Number(b.odo)) || 0) || (Number(a.at) || 0) - (Number(b.at) || 0); });
    return rows;
  }
  function fuelDisplayRows(book) {
    var prev = fuelSeedOdo(book), rows = fuelRows(book);
    return rows.map(function (r) {
      var out = Object.assign({}, r, { displayPrev: prev });
      prev = Math.round(Number(r.odo));
      return out;
    });
  }
  function fuelPrevOdo(book) {
    var rows = fuelRows(book), i, max = null, odo;
    for (i = 0; i < rows.length; i++) {
      odo = Math.round(Number(rows[i].odo));
      if (isFinite(odo) && (max == null || odo > max)) max = odo;
    }
    if (max != null) return max;
    return fuelSeedOdo(book);
  }
  /* Receipt date + optional time in Central Time. No time means noon. */
  function fuelAtFromInput(dateVal, timeVal) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateVal || "").trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], hour = 12, minute = 0, hm = String(timeVal || "").trim(), t, g, i, w, off, chk;
    if (hm) {
      t = /^(\d{1,2}):(\d{2})/.exec(hm) || /^(\d{2})(\d{2})$/.exec(hm);
      if (!t) return null;
      hour = +t[1]; minute = +t[2];
      if (hour > 23 || minute > 59) return null;
    }
    g = Date.UTC(y, mo - 1, d, hour, minute, 0);
    for (i = 0; i < 8; i++) {
      w = ctWall(g);
      off = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - g;
      g = Date.UTC(y, mo - 1, d, hour, minute, 0) - off;
    }
    chk = ctWall(g);
    if (chk.y !== y || chk.m !== mo || chk.d !== d || chk.h !== hour || chk.mi !== minute) return null;
    return g;
  }
  function fuelValidateMissing(book, rec) {
    book = book || {};
    var seed = fuelSeedOdo(book), odo = Math.round(Number(rec && rec.odo)), at = rec && rec.at != null ? Number(rec.at) : NaN, gal, total, priceEach, rows, i, r, ro, ra;
    if (!isFinite(at)) return { ok: false, error: "Enter the date of the receipt." };
    if (!isFinite(odo)) return { ok: false, error: "Enter the odometer." };
    if (seed == null) return { ok: false, error: "Save a starting odometer first." };
    if (!(odo > seed)) return { ok: false, error: "Odometer has to be above the starting odometer." };
    rows = fuelRows(book);
    for (i = 0; i < rows.length; i++) {
      if (Math.round(Number(rows[i].odo)) === odo) return { ok: false, error: "That odometer is already in the log." };
    }
    gal = Math.round(Number(rec && rec.gallons) * 1000) / 1000;
    total = Math.round(Number(rec && rec.price) * 100) / 100;
    if (!(gal > 0) || !(total > 0)) return { ok: false, error: "Gallons and price have to be more than 0." };
    priceEach = Math.round(total / gal * 1000) / 1000;
    for (i = 0; i < rows.length; i++) {
      r = rows[i]; ro = Math.round(Number(r.odo)); ra = Number(r.at) || 0;
      if (ra < at && ro >= odo) return { ok: false, error: "That odometer does not fit the dates around it. An older fill has to have a lower odometer." };
      if (ra > at && ro <= odo) return { ok: false, error: "That odometer does not fit the dates around it. An older fill has to have a lower odometer." };
    }
    return { ok: true, odo: odo, gallons: gal, ppg: priceEach, price: total, at: at };
  }
  function fuelAddMissing(book, rec, now) {
    var v = fuelValidateMissing(book, rec), at, when, prev, rows, i, entry;
    if (!v.ok) return v;
    book = book || {};
    at = v.at;
    while (book["log_" + at]) at += 1;
    when = fuelWhen(at);
    prev = fuelSeedOdo(book);
    rows = fuelRows(book);
    for (i = 0; i < rows.length; i++) { if (Math.round(Number(rows[i].odo)) < v.odo) prev = Math.round(Number(rows[i].odo)); }
    entry = { at: at, date: when.date, time: when.time, prev: prev, odo: v.odo, gallons: v.gallons, price: v.price, ppg: v.ppg, added: true, addedAt: now || Date.now() };
    book["log_" + at] = entry;
    return { ok: true, id: "log_" + at, entry: entry };
  }
  function fuelMath(prev, odo, gallons, price) {
    if ([prev, odo, gallons, price].some(function (v) { return String(v == null ? "" : v).trim() === "" || !isFinite(+v); })) return { ok: false, miles: null, mpg: null, tank: null, ppm: null };
    prev = Math.round(Number(prev)); odo = Math.round(Number(odo));
    gallons = Math.round(Number(gallons) * 1000) / 1000; price = Math.round(Number(price) * 100) / 100;
    var miles = odo - prev;
    if (!(prev >= 0) || !(odo > prev) || !(gallons > 0) || !(price >= 0)) return { ok: false, miles: isFinite(miles) ? miles : null, mpg: null, tank: null, ppm: null };
    var mpg = miles / gallons;
    return { ok: true, prev: prev, odo: odo, gallons: gallons, price: price, miles: miles, mpg: mpg, tank: mpg * 22, ppm: miles ? price / miles : null };
  }
  function fuelFmt(m) {
    if (!m || !m.ok) return { miles: "", mpg: "", tank: "", ppm: "", ppg: "" };
    var ppg = m.gallons > 0 ? m.price / m.gallons : NaN;
    return { miles: String(m.miles), mpg: m.mpg.toFixed(2), tank: m.tank.toFixed(2), ppm: "$" + m.ppm.toFixed(2), ppg: isFinite(ppg) ? "$" + ppg.toFixed(3) : "" };
  }
  function fuelHist(r) {
    var prev = r.displayPrev != null ? r.displayPrev : r.prev;
    var f = fuelFmt(fuelMath(prev, r.odo, r.gallons, r.price));
    return esc(r.date + " " + r.time) + " · odo " + r.odo + " · " + Number(r.gallons).toFixed(3) + " gal · " + f.miles + " mi · " + f.tank + " mi/tank · " + f.mpg + " mpg · " + f.ppg + "/gal · $" + Number(r.price).toFixed(2) + " total · " + f.ppm + "/mi";
  }

  var fuelMonthNowMs = null;
  function fuelMonthStats(book, nowMs) {
    nowMs = nowMs == null ? (fuelMonthNowMs != null ? fuelMonthNowMs : Date.now()) : nowMs;
    var wall = ctWall(nowMs), y = wall.y, m = wall.m, label = "", months, rows, i, r, w, price, gal, mi, spent = 0, gallons = 0, miles = 0, rowGal = 0, rowPrice = 0, nValid = 0, mpg = null, ppm = null;
    try { label = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "long", year: "numeric" }).format(new Date(nowMs)); } catch (e) {
      months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      label = (months[m - 1] || "") + " " + y;
    }
    rows = fuelDisplayRows(book);
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      w = ctWall(Number(r.at) || 0);
      if (w.y !== y || w.m !== m) continue;
      price = Math.round(Number(r.price) * 100) / 100;
      gal = Math.round(Number(r.gallons) * 1000) / 1000;
      if (isFinite(price)) spent += price;
      if (isFinite(gal)) gallons += gal;
      mi = Math.round(Number(r.odo)) - (r.displayPrev != null ? r.displayPrev : Math.round(Number(r.prev)));
      if (!isFinite(mi) || !(mi > 0)) continue;
      miles += mi;
      nValid += 1;
      if (isFinite(gal)) rowGal += gal;
      if (isFinite(price)) rowPrice += price;
    }
    spent = Math.round(spent * 100) / 100;
    gallons = Math.round(gallons * 1000) / 1000;
    if (nValid && miles > 0 && rowGal > 0) mpg = miles / rowGal;
    if (nValid && miles > 0) ppm = rowPrice / miles;
    return { spent: spent, gallons: gallons, miles: miles, mpg: mpg, ppm: ppm, label: label };
  }
  function fuelMonthFmt(s) {
    return {
      spent: "$" + (Number(s && s.spent) || 0).toFixed(2),
      gallons: (Number(s && s.gallons) || 0).toFixed(3),
      miles: String((s && isFinite(s.miles) ? s.miles : 0) || 0),
      mpg: s && s.mpg != null && isFinite(s.mpg) ? s.mpg.toFixed(2) : "\u2014",
      ppm: s && s.ppm != null && isFinite(s.ppm) ? "$" + s.ppm.toFixed(2) : "\u2014",
      label: (s && s.label) || ""
    };
  }
  function fuelMonthBox(id, label, value) {
    return '<div class="gl-fuel-mbox" id="' + id + '"><div class="fine">' + esc(label) + '</div><div class="v">' + esc(value) + "</div></div>";
  }
  function fuelMonthHtml(book) {
    var f = fuelMonthFmt(fuelMonthStats(book));
    return '<div id="gl-fuel-month">' +
      '<div class="gl-fuel-mrow gl-fuel-mrow3">' +
        fuelMonthBox("gl-fuel-m-spent", "$ This month", f.spent) +
        fuelMonthBox("gl-fuel-m-gal", "Gallons", f.gallons) +
        fuelMonthBox("gl-fuel-m-miles", "Miles", f.miles) +
      "</div>" +
      '<div class="gl-fuel-mrow gl-fuel-mrow2">' +
        fuelMonthBox("gl-fuel-m-mpg", "Avg MPG", f.mpg) +
        fuelMonthBox("gl-fuel-m-ppm", "Avg price per mile", f.ppm) +
      "</div>" +
      '<p class="fine" id="gl-fuel-m-label">' + esc(f.label) + "</p></div>";
  }

  /* Month folders are a view only: existing fuel / earnings records are never moved, rewritten, or deleted. */
  var MONTH_FOLDER_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function monthKeyOf(iso) {
    var m = /^(\d{4}-\d{2})/.exec(String(iso || ""));
    return m ? m[1] : "";
  }
  function monthFolderLabel(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(key || "")), y, mo, name;
    if (!m) return "";
    y = m[1]; mo = +m[2];
    name = MONTH_FOLDER_NAMES[mo - 1] || "";
    return (mo < 10 ? "0" + mo : String(mo)) + "-" + y + " " + name;
  }
  function fuelFolderSpent(rows) {
    var spent = 0, i, price;
    rows = rows || [];
    for (i = 0; i < rows.length; i++) {
      price = Math.round(Number(rows[i] && rows[i].price) * 100) / 100;
      if (isFinite(price)) spent += price;
    }
    return Math.round(spent * 100) / 100;
  }
  function fuelFolderGallons(rows) {
    var gallons = 0, i, gal;
    rows = rows || [];
    for (i = 0; i < rows.length; i++) {
      gal = Math.round(Number(rows[i] && rows[i].gallons) * 1000) / 1000;
      if (isFinite(gal)) gallons += gal;
    }
    return Math.round(gallons * 1000) / 1000;
  }
  function earnFolderTotal(monthKey) {
    /* Same value as the Month & year MONTHLY TOTAL box: calc(t).monthTotal / inc("m"), including adjustments, excluding exp. */
    if (!/^\d{4}-\d{2}$/.test(String(monthKey || "")) || !D) return 0;
    return calc(monthKey + "-01").monthTotal;
  }
  function monthButtonName(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(key || "")), name = m ? (MONTH_FOLDER_NAMES[+m[2] - 1] || "") : "";
    return name ? name + " " + m[1] : "";
  }
  function monthFolderTitle(key, kind, total) {
    var label = monthFolderLabel(key);
    if (!label) return "";
    if (kind === "fuel" && total != null && isFinite(Number(total))) return label + ": Fuel $" + Number(total).toFixed(2) + " total";
    if (kind === "earn" && total != null && isFinite(Number(total))) return label + ": Earned $" + Number(total).toFixed(2) + " total";
    return label;
  }
  function monthFolderHtml(key, inner, kind, total) {
    var label = monthFolderTitle(key, kind, total);
    if (!label || !inner) return "";
    /* Green month button (Matthew, Dec 10): the button shows only month and year ("November 2026"); the old summary line, with its total, moves unchanged to the first line inside the opened month. */
    var btn = monthButtonName(key) || label;
    return '<details class="gl-month-folder" data-month="' + esc(key) + '"><summary class="gl-month-btn">' + esc(btn) + '</summary><p class="gl-month-total">' + esc(label) + "</p>" + inner + "</details>";
  }
  function splitMonthGroups(keys, currentKey) {
    var current = [], folders = [], map = {}, order = [], i, k, key;
    for (i = 0; i < keys.length; i++) {
      k = keys[i];
      key = monthKeyOf(k);
      if (!key) continue;
      if (key === currentKey) current.push(k);
      else {
        if (!map[key]) { map[key] = []; order.push(key); }
        map[key].push(k);
      }
    }
    for (i = 0; i < order.length; i++) folders.push({ key: order[i], items: map[order[i]] });
    return { current: current, folders: folders };
  }
  function fuelRowMonthKey(r) {
    var w = ctWall(Number(r && r.at) || 0);
    if (!w || !w.y || !w.m) return "";
    return String(w.y) + "-" + (w.m < 10 ? "0" : "") + String(w.m);
  }
  function fuelNowMonthKey(nowMs) {
    nowMs = nowMs == null ? (fuelMonthNowMs != null ? fuelMonthNowMs : Date.now()) : nowMs;
    var w = ctWall(nowMs);
    return String(w.y) + "-" + (w.m < 10 ? "0" : "") + String(w.m);
  }
  function fuelMonthSplit(book, nowMs) {
    var rows = fuelDisplayRows(book), cur = fuelNowMonthKey(nowMs), current = [], map = {}, order = [], folders = [], i, r, key;
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      key = fuelRowMonthKey(r);
      if (key === cur) current.push(r);
      else if (key) {
        if (!map[key]) { map[key] = []; order.push(key); }
        map[key].push(r);
      }
    }
    order.sort();
    order.reverse();
    for (i = 0; i < order.length; i++) folders.push({ key: order[i], items: map[order[i]] });
    return { current: current, folders: folders, all: rows };
  }
  function fuelLogLis(rows) {
    return rows.slice().reverse().map(function (r) { return "<li>" + fuelHist(r) + "</li>"; }).join("");
  }
  function fuelHtml() {
    if (!fuelForMatthew()) return "";
    var book = (D && D.fuel) || {}, prev = fuelPrevOdo(book), rows = fuelDisplayRows(book);
    var box = "background:#fff;color:#0b2a12;border:2px solid #1f8a3b;border-radius:10px;padding:8px;font-size:18px";
    var head = '<section class="card" id="gl-fuel"><b class="t">Fuel</b>';
    var whenLine = '<p class="fine" id="gl-fuel-when">Date and time are saved automatically.</p>';
    if (prev == null) return head + whenLine + '<label class="fine">Starting odometer <input id="gl-fuel-odo" data-fuel="odo" type="text" inputmode="numeric" autocomplete="off" aria-label="Starting odometer" style="' + box + ';width:160px"></label> <button type="button" class="btn" id="gl-fuel-seed">Save starting odometer</button><p class="fine" id="gl-fuel-msg"></p></section>';
    var last = rows.length ? rows[rows.length - 1] : null, shown = last ? fuelFmt(fuelMath(last.displayPrev, last.odo, last.gallons, last.price)) : fuelFmt(null);
    var miss = '<p style="margin:10px 0 6px"><button type="button" class="btn ghost" id="gl-fuel-miss-open">Add missing receipt</button></p>';
    if (fuelMissOpen) miss += '<div id="gl-fuel-miss" style="margin:8px 0;padding:10px;border:1px solid var(--line);border-radius:10px">' +
      '<p class="fine">Date, price, odometer, and gallons from the receipt.</p>' +
      '<label class="fine">Date <input id="gl-fuel-miss-date" type="date" aria-label="Receipt date" style="' + box + ';width:170px"></label> ' +
      '<label class="fine">Time (optional) <input id="gl-fuel-miss-time" type="time" value="12:00" aria-label="Receipt time, optional, default noon" style="' + box + ';width:130px"></label> ' +
      '<label class="fine">Price <input id="gl-fuel-miss-price" type="text" inputmode="decimal" autocomplete="off" aria-label="Receipt total price" placeholder="0.00" style="' + box + ';width:120px"></label> ' +
      '<label class="fine">Odometer <input id="gl-fuel-miss-odo" data-fuel="odo" type="text" inputmode="numeric" autocomplete="off" aria-label="Receipt odometer" style="' + box + ';width:140px"></label> ' +
      '<label class="fine">Gallons <input id="gl-fuel-miss-gal" data-fuel="gal" type="text" inputmode="decimal" autocomplete="off" aria-label="Receipt gallons" placeholder="0.000" style="' + box + ';width:120px"></label> ' +
      '<button type="button" class="btn" id="gl-fuel-miss-save">Save missing receipt</button>' +
      '<p class="fine" id="gl-fuel-miss-msg"></p></div>';
    return head + fuelMonthHtml(book) + whenLine + '<p class="fine">Previous odometer <b id="gl-fuel-prev">' + prev + "</b> locked</p>" +
      '<label class="fine">Price <input id="gl-fuel-price" type="text" inputmode="decimal" autocomplete="off" aria-label="Fuel price" placeholder="0.00" style="' + box + ';width:120px"></label> ' +
      '<label class="fine">Current odometer <input id="gl-fuel-odo" data-fuel="odo" type="text" inputmode="numeric" autocomplete="off" aria-label="Current odometer" style="' + box + ';width:140px"></label> ' +
      '<label class="fine">Gallons <input id="gl-fuel-gal" data-fuel="gal" type="text" inputmode="decimal" autocomplete="off" aria-label="Gallons" placeholder="0.000" style="' + box + ';width:120px"></label> ' +
      '<button type="button" class="btn" id="gl-fuel-save">Save fill</button><p class="fine" id="gl-fuel-msg"></p>' +
      '<p id="gl-fuel-out">Miles <b id="gl-fuel-miles">' + shown.miles + '</b> · MPG <b id="gl-fuel-mpg">' + shown.mpg + '</b> · Miles per tank <b id="gl-fuel-tank">' + shown.tank + '</b> · Price per mile <b id="gl-fuel-ppm">' + shown.ppm + "</b></p>" +
      miss +
      (function () {
        var split = fuelMonthSplit(book), log = "", i;
        if (split.current.length) log += '<ul id="gl-fuel-log" data-view-rows="5" tabindex="0" aria-label="Fuel log">' + fuelLogLis(split.current) + "</ul>";
        for (i = 0; i < split.folders.length; i++) log += monthFolderHtml(split.folders[i].key, "<ul>" + fuelLogLis(split.folders[i].items) + "</ul>", "fuel", fuelFolderSpent(split.folders[i].items));
        return log;
      })() +
      "</section>";
  }
  function fuelPreview() {
    var prev = fuelPrevOdo((D && D.fuel) || {}), price = document.getElementById("gl-fuel-price"), odo = document.getElementById("gl-fuel-odo"), gal = document.getElementById("gl-fuel-gal");
    if (!price || !odo || !gal) return;
    var m = fuelMath(prev, odo.value, gal.value, price.value), f = fuelFmt(m);
    ["miles", "mpg", "tank", "ppm"].forEach(function (k) { var el = document.getElementById("gl-fuel-" + k); if (el) el.textContent = f[k]; });
  }
  function fuelSaveSeed() {
    if (!fuelForMatthew()) return;
    var el = document.getElementById("gl-fuel-odo"), msg = document.getElementById("gl-fuel-msg"), odo = Math.round(Number(el && el.value));
    if (!(odo >= 0) || String(el && el.value || "").trim() === "") { if (msg) msg.textContent = "Enter the starting odometer."; return; }
    D.fuel = D.fuel || {}; D.fuel.seed = { odo: odo, at: Date.now() }; save(); paint();
  }
  function fuelSaveFill() {
    if (!fuelForMatthew()) return;
    var msg = document.getElementById("gl-fuel-msg"), prev = fuelPrevOdo(D.fuel || {});
    var m = fuelMath(prev, document.getElementById("gl-fuel-odo").value, document.getElementById("gl-fuel-gal").value, document.getElementById("gl-fuel-price").value);
    if (!m.ok) { if (msg) msg.textContent = "Current odometer has to be above the previous one, with gallons and a price."; return; }
    D.fuel = D.fuel || {};
    var at = Date.now();
    while (D.fuel["log_" + at]) at += 1;
    var when = fuelWhen(at);
    D.fuel["log_" + at] = { at: at, date: when.date, time: when.time, prev: m.prev, odo: m.odo, gallons: m.gallons, price: m.price };
    save(); paint();
  }
  var fuelMissOpen = false;
  function fuelSaveMissing() {
    if (!fuelForMatthew()) return;
    var msg = document.getElementById("gl-fuel-miss-msg");
    var dateEl = document.getElementById("gl-fuel-miss-date"), timeEl = document.getElementById("gl-fuel-miss-time");
    var rec = { at: fuelAtFromInput(dateEl && dateEl.value, timeEl && timeEl.value), odo: (document.getElementById("gl-fuel-miss-odo") || {}).value, gallons: (document.getElementById("gl-fuel-miss-gal") || {}).value, price: (document.getElementById("gl-fuel-miss-price") || {}).value };
    D.fuel = D.fuel || {};
    var result = fuelAddMissing(D.fuel, rec);
    if (!result.ok) { if (msg) msg.textContent = result.error; return; }
    fuelMissOpen = false;
    save(); paint();
  }
  if (typeof window !== "undefined") window.__pcsGoalFuel = { math: fuelMath, fmt: fuelFmt, when: fuelWhen, prev: fuelPrevOdo, rows: fuelRows, displayRows: fuelDisplayRows, owner: fuelForMatthew, seed: fuelSeedOdo, atFromInput: fuelAtFromInput, validateMissing: fuelValidateMissing, addMissing: fuelAddMissing, hist: fuelHist, logFit: fuelLogFit, logFitSoon: fuelLogFitSoon, logFitWatch: fuelLogFitWatch, monthStats: fuelMonthStats, monthFmt: fuelMonthFmt, monthNow: function (ms) { if (arguments.length) fuelMonthNowMs = (ms == null || ms === "" ? null : Number(ms)); return fuelMonthNowMs; }, monthFolderLabel: monthFolderLabel, monthFolderTitle: monthFolderTitle, monthKeyOf: monthKeyOf, fuelMonthSplit: fuelMonthSplit, fuelNowMonthKey: fuelNowMonthKey, fuelFolderSpent: fuelFolderSpent, fuelFolderGallons: fuelFolderGallons };
  function paint() { paint.editK = null; /* v2.0d.4 r2 (Harry): every redraw rebuilds the add row as "Add", so no edit may survive it */
    if (snapToday()) save(); /* first open after midnight, or once goals are set */
    var c = calc(), s = D.settings, h = "";
    h += '<div id="gl-top">' + topHtml(c) + '</div>';
    h += fuelHtml();
    function f(id, l, v) { return '<label><span class="fine">' + l + '</span><input id="' + id + '" type="text" ' + (id === "gl-s-days" ? 'inputmode="numeric" pattern="[0-9]*"' : 'inputmode="decimal"') + ' autocomplete="off" value="' + esc(v == null ? "" : v) + '" style="width:130px"></label>'; }
    function o(id, l, v, tag) { return '<div class="gl-ov" style="display:inline-block;margin:4px 8px 4px 0;position:relative;z-index:2"><span class="fine" style="display:block">' + l + ' <b id="' + tag + '" style="color:var(--lite)"></b></span><input id="' + id + '" class="gl-ovin" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="auto" aria-label="' + esc(l) + ' (blank = auto)" value="' + esc(v == null ? "" : v) + '" style="width:130px"></div>'; }
    h += '<form class="card" id="gl-f-set"><b class="t">Goals</b><br>' + f("gl-s-year", "Year goal $", s.year) + o("gl-s-month", "Monthly goal $", s.monthOv, "gl-t-month") + o("gl-s-week", "Weekly goal $", s.weekOv, "gl-t-week") + o("gl-s-day", "Set today\u2019s goal $ (today only)", s.dayOvDate === c.t ? s.dayOv : null, "gl-t-day") + f("gl-s-days", "Days left in week", c.dLeft) + f("gl-s-wround", "Round weekly up to $ (e.g. 100)", s.weekRound) + '<div style="display:inline-block;margin:6px 10px 6px 0"><span class="fine" style="display:block">Work days: Mon\u2013Sat (6 a week)</span><span class="fine" style="display:block;font-size:15px">Use the big \u201cWorking Sunday\u201d switch at the top for a 7-day week.</span></div>' + f("gl-s-uber", "Uber week goal $", s.uber) +
      '<p class="fine">Leave Monthly / Weekly / Today blank for <b>auto</b>; type a number to override, clear it to go back to auto.</p><p class="fine" id="gl-formula"></p>' +
      '<br><button class="btn" type="submit">Save goals</button> <span class="fine" id="gl-set-msg">Saves automatically as you type.</span></form>';
    h += WEEKCHK(c);
    h += ADJHTML(c);
    h += REST(c);
    paint.daysShown = String(c.dLeft == null ? "" : c.dLeft); /* v76j: the Days left box only counts as typed when it really changed */
    app.innerHTML = h; bind(); bindAdj(); updGoalTags(c); numPad(app); syncLine();
    paint.focusQ = false; /* v77.25 (Matthew): never refocus the amount box after a repaint; keyboard stays closed after Save */
  }
  /* v75l: everything above the Goals form; re-rendered on each goal keystroke without touching the Goals inputs (keeps the keyboard up) */
  function paintTop() { var top = document.getElementById("gl-top"); if (!top || !D) return; if (snapToday()) save(); var c = calc(); top.innerHTML = topHtml(c); syncLine(); bindTop(); numPad(top); updGoalTags(c); updYtd(c); }
  function updGoalTags(c) { function t(id, ov, auto, cents) { var el = document.getElementById(id); if (el) el.textContent = ov != null ? "override (auto " + $m(auto, cents) + ")" : "auto " + $m(auto, cents); }
    t("gl-t-month", c.monthOv, c.monthAuto); t("gl-t-week", c.weekOv, c.weekAuto); t("gl-t-day", c.dayOv, c.dailyAuto, true);
    var f = document.getElementById("gl-formula"); if (f) f.innerHTML = "Monthly = (year goal \u2212 year income before this month " + $m(c.yBefore) + ") \u00f7 " + c.mLeft + " months left \u00b7 Weekly = (monthly \u2212 month income before this week " + $m(c.mBefore) + ") \u00f7 " + c.wLeft + " weeks left \u00b7 Today = (weekly \u2212 week income before today " + $m(c.wBefore, true) + ") \u00f7 days left. Adjustments count as income."; }
  /* v76e: Saturday shows what Sunday would need; Sunday shows off unless working it.
     v76j (Matthew): 6-day week, Sunday off unless Working Sunday is on for this week. Saturday with Sunday off = today's goal is
     the whole week remaining, so the old "Sunday catch-up needed" line is reworded. */
  function sunLine(c) { var wr = c.weekRem, has = wr != null && wr > 0.005;
    if (c.dow === 5 && c.sunWork) return has ? '<p style="font-size:20px;font-weight:800;color:#ffd27a;margin:10px 0 4px">Working Sunday: the week remaining ' + $m(wr, true) + " is split over today and Sunday.</p>" : "";
    if (c.dow === 5) return has ? '<p style="font-size:20px;font-weight:800;color:#ffd27a;margin:10px 0 4px">Sunday is off: today\u2019s goal covers the rest of the week (' + $m(wr, true) + ").</p>" : "";
    if (c.dow === 6 && c.offToday) return '<p class="fine" style="font-size:16px;margin:10px 0 4px">Sunday is your day off' + (has ? " (week remaining " + $m(wr, true) + " is catch-up if you work today)" : " and the week goal is met") + '. Turn on \u201cWorking Sunday\u201d or log a ride to make the week remaining today\u2019s goal.</p>';
    return ""; }
  /* v76j: big Working Sunday switch on the Monthly Goal screen, saved for THIS week only (settings.workSunDate = this week's Sunday,
     so it resets every Monday; it rides in the encrypted ledger backup + sync with the other settings) */
  function sunToggleHtml(c) { var on = !!c.sunOn, auto = !on && c.sunInc > 0;
    return '<button type="button" id="gl-b-sun" role="switch" aria-checked="' + (on ? "true" : "false") + '" style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:64px;margin:10px 0 4px;padding:10px 14px;border-radius:14px;border:3px solid ' + (on ? "#1f8a3b" : "#3fae5a") + ';background:' + (on ? "#bfeac7" : "#e8f7ea") + ';color:#0b3d17;font-size:20px;font-weight:800;text-align:left;cursor:pointer">' +
      '<span>Working Sunday (' + esc(fmtD(c.sun)) + ')<span style="display:block;font-size:15px;font-weight:700;color:#0b3d17">' + (on ? "On: this week is 7 days, Mon\u2013Sun" : auto ? "Off, but rides are logged on Sunday, so Sunday counts" : "Off: this week is 6 days, Mon\u2013Sat") + '</span></span>' +
      '<span aria-hidden="true" style="flex:0 0 auto;display:inline-block;min-width:76px;padding:8px 12px;border-radius:999px;text-align:center;font-size:20px;font-weight:900;background:' + (on ? "#1f8a3b" : "#ffffff") + ';color:' + (on ? "#ffffff" : "#0b3d17") + ';border:2px solid #1f8a3b">' + (on ? "ON" : "OFF") + '</span></button>'; }
  /* goal-hourly (Matthew 2026-10-19): Today's hourly average = today's ledger entries (rides + tips, every source; same day as the tape)
     / hours since the first driver-app shift start today (rides/DRVRMLES/{id}/{day}/shifts, read-only). If the driver app has
     nothing for today, it counts from the first ledger entry today. Updates every minute. */
  var HR = { id: (typeof window !== "undefined" && window.PCS_GOAL_DRIVER_ID) || "mwragge_privatetaxiservices_net", day: "", start: 0, at: 0, busy: false };
  function hrDayOf(ms) { return new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); }
  function hrPrevDay(d) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); }
  function hrShiftStart(rows, day) { var best = 0; (rows || []).forEach(function (row) { if (!row || typeof row !== "object") return; var c = [Number(row.startedAt) || 0];
      Object.keys(row.shifts || {}).forEach(function (k) { var x = row.shifts[k] || {}; c.push(Number(x.shiftStartedAt) || Number(k) || 0); });
      c.forEach(function (ms) { if (ms > 0 && hrDayOf(ms) === day && (!best || ms < best)) best = ms; }); }); return best; }
  /* v77.13 (Matthew 10/20): on-shift time only. Each driver-app shift (rows/DRVRMLES/{id}/{day}.shifts[start] = {shiftStartedAt,
     shiftEndedAt}) is one span; the row's own open shift (shiftStartAt/startedAt, not shiftClosed) runs to now. Spans are clipped to
     today (CT), merged, and summed, so gaps between shifts never count. Pure (tested). */
  function hrDayStartMs(day) { for (var h = 4; h <= 7; h += 1) { var ms = Date.parse(day + "T0" + h + ":00:00Z"); if (hrDayOf(ms) === day && hrDayOf(ms - 3600000) !== day) return ms; } return Date.parse(day + "T05:00:00Z"); }
  function hrSpans(rows, day, now) { var sp = [], d0 = hrDayStartMs(day), open = false;
    (rows || []).forEach(function (row) { if (!row || typeof row !== "object") return; var sh = row.shifts || {}, starts = {};
      Object.keys(sh).forEach(function (k) { var x = sh[k] || {}, a = Number(x.shiftStartedAt) || Number(k) || 0, b = Number(x.shiftEndedAt) || 0; if (a > 0) { starts[a] = 1; sp.push([a, b > 0 ? b : now]); if (!(b > 0)) open = true; } });
      var ra = Number(row.shiftStartAt) || Number(row.startedAt) || 0, closed = row.shiftClosed === true || !!row.staleClosedAt;
      if (ra > 0 && !starts[ra]) { if (!closed) { sp.push([ra, now]); open = true; } else { var re = Number(row.shiftEndedAt) || Number(row.lastUpdate) || 0; if (re > ra) sp.push([ra, re]); } }
      else if (ra > 0 && starts[ra] && !closed) { sp.forEach(function (s) { if (s[0] === ra && s[1] < now) { s[1] = now; open = true; } }); } }); /* reopened after a close */
    sp = sp.map(function (s) { return [Math.max(s[0], d0), Math.min(s[1], now)]; }).filter(function (s) { return s[1] > s[0]; }).sort(function (a, b) { return a[0] - b[0]; });
    var m = []; sp.forEach(function (s) { var l = m[m.length - 1]; if (l && s[0] <= l[1]) l[1] = Math.max(l[1], s[1]); else m.push([s[0], s[1]]); });
    var ms = 0; m.forEach(function (s) { ms += s[1] - s[0]; }); var last = m[m.length - 1];
    return { spans: m, ms: ms, first: m.length ? m[0][0] : 0, open: !!(open && last && last[1] >= now), end: last ? last[1] : 0 }; }
  function hrFetch(day) { if (HR.busy || typeof fetch !== "function") return; if (HR.day === day && Date.now() - HR.at < 60000) return; /* v77.13: 1 min, so a clock-out / clock-in shows within a minute */ HR.busy = true;
    var base = ((typeof window !== "undefined" && window.PCS_DATABASE_URL) || "https://pts-maps-rides-default-rtdb.firebaseio.com").replace(/\/+$/, "") + "/rides/DRVRMLES/" + encodeURIComponent(HR.id) + "/";
    function one(d) { return fetch(base + d + ".json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    Promise.all([one(day), one(hrPrevDay(day))]).then(function (rows) { HR.day = day; HR.start = hrShiftStart(rows, day); HR.rows = rows; HR.at = Date.now(); })
      .then(function () { HR.busy = false; hrPaint(); }, function () { HR.busy = false; }); }
  function hrCalc(entries, day, shiftStart, now) { /* shiftStart: hrSpans() result (v77.13) or a start ms (old) */ var sum = 0, first = 0; Object.keys(entries || {}).forEach(function (k) { var e = entries[k]; if (!e || e.date !== day || e.line === "exp" || e.type === "adjustment") return;
      sum += Number(e.amount) || 0; var a = Number(e.at) || 0; if (a > 0 && hrDayOf(a) === day && (!first || a < first)) first = a; });
    var S = shiftStart && typeof shiftStart === "object" ? shiftStart : null;
    if (S && S.first > 0) { var sm = Math.floor(S.ms / 60000); return { sum: Math.round(sum * 100) / 100, from: S.first, kind: "shift", mins: sm, open: S.open, end: S.end, shifts: S.spans.length,
      rate: sm >= 1 ? Math.round(sum / (sm / 60) * 100) / 100 : null }; }
    var useShift = !S && shiftStart > 0 && shiftStart <= now, from = useShift ? shiftStart : first, kind = useShift ? "shift" : first ? "entry" : "";
    var mins = from ? Math.floor((now - from) / 60000) : 0, rate = mins >= 1 ? Math.round(sum / (mins / 60) * 100) / 100 : null;
    return { sum: Math.round(sum * 100) / 100, from: from, kind: kind, mins: mins, rate: rate }; }
  function hrText(h) { if (!h.kind) return "Starts with your first entry today";
    var t = new Date(h.from).toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }), dur = Math.floor(h.mins / 60) + "h " + (h.mins % 60) + "m";
    var money = (h.rate == null || h.mins < 15 ? "\u2014" : /* v77.18: dash for the first 15 min (Harry) */ "$" + h.rate.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")) + "/hr \u00b7 ";
    if (h.kind === "shift" && h.open === false) return money + dur + " on shift \u00b7 clocked out " + new Date(h.end).toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }) + " CT"; /* v77.13 */
    if (h.kind === "shift" && h.shifts > 1) return money + dur + " on shift (" + h.shifts + " shifts) CT";
    return money + dur + (h.kind === "shift" ? " since " + t : " since first entry " + t) + " CT"; }
  function hrHtml(day) { day = day || today(); hrFetch(day); var nw = Date.now(), h = hrCalc(D && D.entries, day, HR.day === day && HR.rows ? hrSpans(HR.rows, day, nw) : 0, nw); /* v77.13 */
    hrStore(day, h);
    return '<div style="font-size:30px;font-weight:900;color:var(--lite,#7ee08f);line-height:1.2">' + esc(hrText(h).replace(/ CT$/, "")) + '</div>'; }
  /* v77.13b (Matthew 10/20 "grouped with my daily numbers"): each day's hours on shift + $/hr are kept with the day (D.dayHrs[day], synced per day
     like settings) so past days show $/hr next to their totals. Pure (tested). */
  function hrRecord(h) { return h && h.kind === "shift" ? { mins: h.mins, rate: h.rate, sum: h.sum, end: h.open ? 0 : h.end || 0, open: !!h.open } : null; }
  function hrNeedSave(prev, rec) { if (!rec) return false; if (!prev) return true; return prev.open !== rec.open || prev.end !== rec.end || prev.sum !== rec.sum || (!rec.open && prev.rate !== rec.rate) /* v77.18: closed shift saves its final rate */ || Math.abs((prev.mins || 0) - rec.mins) >= 15; }
  function hrStore(day, h) { if (!D) return; var rec = hrRecord(h), m = D.dayHrs = D.dayHrs || {}; if (!hrNeedSave(m[day], rec)) return; m[day] = rec; try { var p = save(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  /* v77.18 (Matthew 10/21: 10/20 row $473.67, 13h 57m, $0.00/hr): past-day $/hr is computed at render time = daily total /
     on-shift hours (the stored rate was saved while the total was still 0 and nothing re-saved it after midnight). Pure (tested). */
  function hrRateOf(total, mins) { return mins > 0 ? Math.round(total / (mins / 60) * 100) / 100 : null; }
  function hrFixPast(m, day, total) { var r = m && m[day]; if (!r || !(r.mins > 0) || r.open) return false; var rt = hrRateOf(total, r.mins);
    if (r.rate === rt && r.sum === total) return false; m[day] = Object.assign({}, r, { rate: rt, sum: total }); return true; }
  function dayTotal(day) { var s = 0; Object.keys((D && D.entries) || {}).forEach(function (k) { var e = D.entries[k]; if (e && e.date === day && e.line !== "exp" && e.type !== "adjustment") s += Number(e.amount) || 0; }); return Math.round(s * 100) / 100; }
  function pdWk(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); if (!m) return ""; return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]; } /* v2.0l item 6: day of the week */
  function pastDayKeys(t) { var days = {};
    Object.keys((D && D.dayHrs) || {}).forEach(function (d) { if (d < t && /^\d{4}-\d{2}-\d{2}$/.test(d)) days[d] = 1; });
    Object.keys((D && D.entries) || {}).forEach(function (k) { var e = D.entries[k], d = String(e && e.date || ""); if (d < t && /^\d{4}-\d{2}-\d{2}$/.test(d)) days[d] = 1; });
    return Object.keys(days).sort().reverse(); }
  function dayView(t) { var d = paint.dayPick; return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < t ? d : t; }
  function pickDay(d, t) { t = t || today(); if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !(d < t)) { paint.dayPick = null; return ""; } paint.dayPick = paint.dayPick === d ? null : d; return paint.dayPick || ""; }
  /* v2.0m-ag: the viewed day is only this in-memory flag. A second tap on the selected past day is not the return path. */
  var returnTodayAt = 0;
  function onReturnToday(e) { if (e && e.button > 0) return; var now = Date.now(); if (!paint.dayPick && now - returnTodayAt < 700) return; returnTodayAt = now; paint.dayPick = null; paint.monthPick = ""; paint(); }
  function bindReturnToday() { var b = document.getElementById("gl-b-return-today"); if (!b) return;
    b.onclick = onReturnToday; b.onpointerup = onReturnToday; b.ontouchend = onReturnToday;
    if (b.addEventListener) { b.addEventListener("click", onReturnToday); b.addEventListener("pointerup", onReturnToday); b.addEventListener("touchend", onReturnToday); } }
  function pastDayRow(d, hr) {
    var r = hr[d], on = paint.dayPick === d;
    return '<tr class="b"><td style="text-align:left"><button type="button" class="gl-pastday" data-day="' + esc(d) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(pdWk(d) + " " + fmtD(d)) + '</button></td><td class="r pos">' + $m(dayTotal(d), true) + '</td><td class="r">' + (r ? Math.floor(r.mins / 60) + "h " + (r.mins % 60) + "m" : "\u2014") + '</td><td class="r pos">' + (r && r.mins > 0 ? "$" + hrRateOf(dayTotal(d), r.mins).toFixed(2) : "\u2014") + "</td></tr>";
  }
  function pastDaysTable(days, hr) {
    return '<table style="margin-top:8px"><tr class="fine"><th style="text-align:left">Past days</th><th class="r">Daily total</th><th class="r">On shift</th><th class="r">$/hr</th></tr>' + days.map(function (d) { return pastDayRow(d, hr); }).join("") + "</table>";
  }
  function pastDaysHtml(t) { var hr = (D && D.dayHrs) || {}, list = pastDayKeys(t); if (!list.length) return "";
    var fixed = false, g, folders = "", i; list.forEach(function (d) { if (hrFixPast(hr, d, dayTotal(d))) fixed = true; }); /* v77.18: save the corrected rate once */
    if (fixed && D) { try { var sp = save(); if (sp && sp.catch) sp.catch(function () {}); } catch (e) {} }
    g = splitMonthGroups(list, monthKeyOf(t));
    folders = pastMonthPicker(g.folders, hr);
    return '<div id="gl-past" tabindex="0" role="region" aria-label="Past days"><button type="button" class="btn" id="gl-b-return-today">Return to today</button><div class="gl-past-scroll" data-view-rows="7">' + (g.current.length ? pastDaysTable(g.current, hr) : "") + "</div>" + folders + "</div>"; }
  /* v2.0m-cx (Matthew 12/11): the stacked green month buttons took too much room. ONE "Past months" drop-down lists the same months in the same
     order with the same text; choosing one shows exactly what opening that month's folder showed (pastDaysTable of that month's days, same
     rows, same day taps). Display only: no ledger data or math. The fuel log's month folders are unchanged. */
  function pastMonthPicker(folders, hr) {
    var opts = "", views = "", i, f, label, inner, pick = paint.monthPick || "";
    for (i = 0; i < folders.length; i++) {
      f = folders[i]; label = monthFolderTitle(f.key, "earn", earnFolderTotal(f.key)); inner = pastDaysTable(f.items, hr);
      if (!label || !inner) continue;
      opts += '<option value="' + esc(f.key) + '"' + (pick === f.key ? " selected" : "") + ">" + esc(monthButtonName(f.key) || label) + "</option>"; /* the same text the green month button showed */
      views += '<div class="gl-month-view" data-month="' + esc(f.key) + '"' + (pick === f.key ? "" : " hidden") + '><p class="gl-month-total">' + esc(label) + "</p>" + inner + "</div>"; /* what the opened folder showed: its total line, then the table; every month stays in the page like the closed folders did */
    }
    if (!opts) return "";
    return '<div class="gl-month-pick"><select id="gl-past-month" aria-label="Past months"><option value=""' + (pick ? "" : " selected") + ">Past months</option>" + opts + "</select></div>" + views;
  }
  function bindMonthPick() { var sel = typeof document !== "undefined" && document.getElementById ? document.getElementById("gl-past-month") : null; if (!sel) return;
    sel.onchange = function () { paint.monthPick = sel.value || "";
      Array.prototype.forEach.call(document.querySelectorAll("#gl-past .gl-month-view"), function (v) { v.hidden = v.getAttribute("data-month") !== paint.monthPick; }); }; }
  function hrPastHtml(day) { var r = ((D && D.dayHrs) || {})[day], mins = r && r.mins > 0 ? r.mins : 0, rate = mins ? hrRateOf(dayTotal(day), mins) : null, dur = mins ? Math.floor(mins / 60) + "h " + (mins % 60) + "m" : "";
    var text = mins ? ((rate == null || mins < 15 ? "\u2014" : "$" + rate.toFixed(2)) + "/hr \u00b7 " + dur + " on shift") : "\u2014";
    return '<div style="font-size:30px;font-weight:900;color:var(--lite,#7ee08f);line-height:1.2">' + esc(text) + "</div>"; }
  function hrPaint() { var el = typeof document !== "undefined" && document.getElementById("gl-hr"); if (!el || !D) return; var day = dayView(today()); el.innerHTML = day < today() ? hrPastHtml(day) : hrHtml(day); }
  if (typeof setInterval === "function") setInterval(hrPaint, 60000);
  if (typeof window !== "undefined") window.__pcsGoalHourly = { hrCalc: hrCalc, hrText: hrText, hrShiftStart: hrShiftStart, hrPrevDay: hrPrevDay, hrSpans: hrSpans, hrDayStartMs: hrDayStartMs, hrRecord: hrRecord, hrNeedSave: hrNeedSave, hrRateOf: hrRateOf, hrFixPast: hrFixPast, pastDaysHtml: function (t) { return pastDaysHtml(t); }, pastDayKeys: function (t) { return pastDayKeys(t); }, dayPick: function (d, t) { return pickDay(d, t); }, hrPaint: function () { hrPaint(); }, splitMonthGroups: splitMonthGroups, monthFolderLabel: monthFolderLabel, monthFolderTitle: monthFolderTitle, monthKeyOf: monthKeyOf, monthButtonName: monthButtonName, earnFolderTotal: earnFolderTotal, pastDaysTable: function (days) { return pastDaysTable(days, (D && D.dayHrs) || {}); } };
  /* v3.0e (Matthew 1/1/2027): after the year rolled over, 2026 year totals left the Month & year card.
     Read-only recap of stored 2026 ledger numbers. Never writes, never guesses: blank when that slice has no stored data. */
  function yearLastDay(y, m) { var next = m === 12 ? (Number(y) + 1) + "-01-01" : y + "-" + (m + 1 < 10 ? "0" : "") + (m + 1) + "-01"; return addDays(next, -1); }
  function yearEntryHit(y, pred) {
    var hit = false, yy = String(y);
    Object.keys((D && D.entries) || {}).forEach(function (k) { var e = D.entries[k], d = String(e && e.date || ""); if (d.slice(0, 4) === yy && (!pred || pred(e))) hit = true; });
    return hit;
  }
  function yearAdjHit(y, line, tip) {
    var yy = String(y), A = (D && D.adj) || {}, YS = D && D.yearStart;
    if (line == null) {
      var any = false;
      Object.keys(A).forEach(function (k) { var s = A[k]; if (s && ((s.y != null && String(s.yThru || "").slice(0, 4) === yy) || (s.m != null && String(s.mMonth || "").slice(0, 4) === yy))) any = true; });
      return any || !!(YS && String(YS.thru || "").slice(0, 4) === yy);
    }
    var s = A[line + (tip ? ":tip" : "")];
    if (s && s.y != null && String(s.yThru || "").slice(0, 4) === yy) return true;
    if (s && s.m != null && String(s.mMonth || "").slice(0, 4) === yy) return true;
    if (YS && String(YS.thru || "").slice(0, 4) === yy) {
      var sp = YS.split || {}, key = line + (tip ? ":tip" : "");
      if (sp[key] != null) return true;
      if (!tip && line === "oth" && !Object.keys(sp).length) return true;
    }
    return false;
  }
  function yearGoalStored(y) {
    var s = (D && D.settings) || {}, yy = String(y);
    if (s.yearGoals && s.yearGoals[yy] != null) return goal(s.yearGoals[yy]);
    if (String(s.yearFor || "") === yy) return goal(s.year);
    if (today().slice(0, 4) === yy) return goal(s.year);
    return null;
  }
  function yearFuelRecap(y) {
    if (!fuelForMatthew()) return null;
    var rows = fuelDisplayRows((D && D.fuel) || {}), i, r, w, spent = 0, gallons = 0, miles = 0, n = 0;
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      w = r.at ? ctWall(Number(r.at) || 0) : null;
      if (!w || String(w.y) !== String(y)) continue;
      n += 1;
      if (isFinite(Number(r.price))) spent += Math.round(Number(r.price) * 100) / 100;
      if (isFinite(Number(r.gallons))) gallons += Math.round(Number(r.gallons) * 1000) / 1000;
      var mi = Math.round(Number(r.odo)) - (r.displayPrev != null ? r.displayPrev : Math.round(Number(r.prev)));
      if (isFinite(mi) && mi > 0) miles += mi;
    }
    if (!n) return { fills: 0, spent: null, gallons: null, miles: null };
    return { fills: n, spent: Math.round(spent * 100) / 100, gallons: Math.round(gallons * 1000) / 1000, miles: miles };
  }
  function yearRecap(y) {
    y = String(y || "2026");
    var end = y + "-12-31", c = calc(end), hasYear = yearEntryHit(y) || yearAdjHit(y), lines = [], months = [], m, key, last, mc, mHas;
    LINES.forEach(function (l) {
      var lineHas = yearEntryHit(y, function (e) { return e.line === l[0]; }) || yearAdjHit(y, l[0], false) || yearAdjHit(y, l[0], true);
      lines.push({ id: l[0], name: l[1], total: lineHas ? c.g("y", l[0]) : null, tips: lineHas && c.g("y", "tip:" + l[0]) ? c.g("y", "tip:" + l[0]) : null });
    });
    for (m = 1; m <= 12; m++) {
      key = y + "-" + (m < 10 ? "0" : "") + m;
      last = yearLastDay(y, m);
      mHas = yearEntryHit(y, function (e) { return String(e.date || "").slice(0, 7) === key; });
      if (!mHas) { var A = (D && D.adj) || {}; Object.keys(A).forEach(function (k) { if (A[k] && A[k].m != null && A[k].mMonth === key) mHas = true; }); }
      mc = mHas && last ? calc(last) : null;
      months.push({ key: key, name: MONTH_FOLDER_NAMES[m - 1], total: mc ? mc.monthTotal : null });
    }
    return { year: y, hasYear: hasYear, yearTotal: hasYear ? c.yearTotal : null, yearGoal: yearGoalStored(y), lines: lines, months: months, fuel: yearFuelRecap(y) };
  }
  function yearRecapMoney(n) { return n == null ? "\u2014" : $m(n, true); }
  function yearRecapHtml(y) {
    var open = !!paint.yearRecap, r = open ? yearRecap(y) : null, h = '<div class="card" id="gl-year-recap"><button type="button" class="btn" id="gl-b-year-recap" aria-expanded="' + (open ? "true" : "false") + '">' + esc(y) + " recap</button>";
    if (!open || !r) return h + "</div>";
    h += '<div id="gl-year-recap-body" style="margin-top:10px"><p class="fine">Read-only. Stored ' + esc(y) + " numbers only.</p>";
    h += "<table>" + row("YEAR GOAL", yearRecapMoney(r.yearGoal)) + row("YEAR TOTAL", yearRecapMoney(r.yearTotal)) + "</table>";
    h += '<b class="t">Income lines</b><table>' + r.lines.map(function (l) { return "<tr><td>" + esc(l.name) + '</td><td class="r">' + yearRecapMoney(l.total) + "</td></tr>" + (l.tips != null ? '<tr class="fine"><td>\u21b3 of which tips</td><td class="r">' + yearRecapMoney(l.tips) + "</td></tr>" : ""); }).join("") +
      '<tr class="b"><td><b>TOTAL income</b></td><td class="r"><b>' + yearRecapMoney(r.yearTotal) + "</b></td></tr></table>";
    h += '<b class="t">Months</b><table>' + r.months.map(function (mo) { return "<tr><td>" + esc(mo.name) + '</td><td class="r">' + yearRecapMoney(mo.total) + "</td></tr>"; }).join("") + "</table>";
    if (r.fuel) h += '<b class="t">Fuel</b><table>' + row("Fuel total", yearRecapMoney(r.fuel.spent)) + row("Gallons", r.fuel.gallons == null ? "\u2014" : Number(r.fuel.gallons).toFixed(3)) + row("Miles", r.fuel.miles == null ? "\u2014" : String(r.fuel.miles)) + "</table>";
    h += "</div></div>";
    return h;
  }
  if (typeof window !== "undefined") window.__pcsGoalYearRecap = { recap: yearRecap, html: yearRecapHtml, goal: yearGoalStored, open: function (on) { paint.yearRecap = !!on; } };
  function topHtml(c) {
    var g = c.g, h = "";
    h += '<div class="row" style="justify-content:space-between"><h1>Monthly Goal</h1><button class="btn ghost" id="gl-b-lock">Lock</button></div>';
    h += GS ? gsBarHtml() + '<div class="row" style="justify-content:flex-end"><span class="fine" id="gl-ver" style="opacity:.7">goal v77.19-hr-test \u00b7 75x</span></div>' : '<div class="row" style="justify-content:space-between"><span id="gl-sync" style="color:#7ee08f;font-weight:700;font-size:15px"></span><span class="fine" id="gl-ver" style="opacity:.7">goal v77.19-hr \u00b7 75x</span></div>';
    var roll = '<div class="fine">' + (c.dayOv != null ? "you set it for today" : c.snap ? "fixed for today" : "") + '</div>', tr = c.todayRem;
    h += '<div class="card hero"><b class="t">TODAY \u00b7 ' + esc(c.t) + '</b><div class="grid">' + big("Weekly goal", $m(c.weekGoal), weekBar(c)) + big("Days left in week", c.dLeft == null ? "\u2014" : String(c.dLeft), '<div class="fine">' + (c.typedToday ? "you typed it for today" : c.offToday ? "Sunday is off" : c.sunWork ? "Mon\u2013Sun, working Sunday" : "Mon\u2013Sat, Sunday off") + '</div>') + /* v77.13b: hourly moved under DAILY TOTAL */
      big("Today's goal", $m(c.daily, true), roll + '<button type="button" class="btn" id="gl-b-recalc" style="font-size:20px;padding:12px 22px;margin-top:6px">Recalculate today</button>') + big("Today remaining", tr != null && tr < 0 ? "ahead by " + $m(-tr, true) : $m(tr, true)) + big("Week remaining", $m(left(c.weekRem), true), '<div class="fine">before today ' + $m(c.weekRemBefore, true) + '</div>') + big("Month remaining", $m(left(c.monthRem), true), '<div class="fine">before today ' + $m(c.monthRemBefore, true) + '</div>') + big("Month daily pace", $m(c.monthPace, true), '<div class="fine">' + c.mdLeft + ' days, ' + (c.sunWork ? "7 this week, then 6 a week" : "6 a week") + '</div>') +
      '</div>' + sunToggleHtml(c) + sunLine(c) + howToday(c) + '</div>';
    var day = dayView(c.t), dayNow = day === c.t, ids = Object.keys(D.entries).filter(function (k) { return D.entries[k].date === day && D.entries[k].line !== "exp"; }).sort(function (a, b) { return (D.entries[a].at || 0) - (D.entries[b].at || 0); });
    var run = 0, tape = ids.map(function (k) { var e = D.entries[k]; run += Number(e.amount) || 0; var rem = !dayNow || c.daily == null ? null : c.daily - run;
      var tm = entTime(e); return '<tr class="b"><td style="text-align:left">' + esc(name(e.line).replace(/ \(.*\)/, "") + (e.line === "exp" ? "" : e.tip ? " tip" : " ride")) + (tm ? '<div class="gl-tm" style="font-size:13px;color:#b9cdb9;font-weight:600">' + esc(tm) + '</div>' : "") + '</td><td class="r">+' + $m(e.amount, true) + '</td><td class="r pos">' + $m(run, true) + '</td><td class="r" style="color:' + (rem != null && rem <= 0 ? "var(--lite)" : "var(--goldt)") + '">' + (rem != null && rem < 0 ? "ahead by " + $m(-rem, true) : $m(rem, true)) + '</td><td class="gl-nt">' + noteCell(k, e) + '</td><td class="r"><button class="btn ghost" data-edit="' + esc(k) + '">Edit</button> <button class="btn ghost" data-del="' + esc(k) + '">Undo</button></td></tr>'; }).reverse().join("");
    var shown = dayNow ? c.dayGross : Math.round(run * 100) / 100;
    h += '<div class="card day" data-day="' + esc(day) + '"><div class="fine">DAILY TOTAL' + (dayNow ? "" : " \u00b7 " + esc(pdWk(day) + " " + fmtD(day))) + '</div><div class="total">' + $m(shown, true) + '</div><div id="gl-hr">' + (dayNow ? hrHtml(c.t) : hrPastHtml(day)) + '</div>' + pastDaysHtml(c.t) +
      '<form id="gl-f-q" class="row"><input id="gl-q-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="Ride 0.00" aria-label="Ride amount"><input id="gl-q-tip" type="text" inputmode="decimal" autocomplete="off" placeholder="Tip" aria-label="Tip (optional)" style="font-size:28px;width:120px;text-align:right"><input id="gl-q-note" type="text" maxlength="120" autocomplete="off" placeholder="Note" aria-label="Note (optional)" style="font-size:18px;flex:1 1 140px;min-width:110px;max-width:260px"><select id="gl-q-line" aria-label="Source">' +
      LINES.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === "pcs" ? " selected" : "") + ">" + l[1] + "</option>"; }).join("") + '</select><button class="btn" type="submit" id="gl-q-go" style="font-size:20px;padding:10px 26px">Add</button><button class="btn ghost" type="button" id="gl-q-cancel" style="display:none">Cancel edit</button><button class="btn" type="button" id="gl-q-delete" style="display:none;background:#c62828;color:#fff;border-color:#c62828">Delete</button></form>' +
      (tape ? '<table id="gl-day-tape" style="margin-top:8px"><tr class="fine"><th style="text-align:left">Source</th><th class="r">Amount</th><th class="r">Daily total</th><th class="r">Goal left</th><th style="text-align:left">Note</th><th></th></tr>' + tape + "</table>" : "") +
      "</div>";
    h += '<div class="card"><b class="t">Week</b><table>' + row("WEEKLY GOAL", $m(c.weekGoal)) + row("<b>Left for the week</b>", $m(left(c.weekRem))) + row("WEEK TOTAL", $m(c.weekTotal)) +
      row("UBER GOAL", $m(c.uberG)) + row("UBER WEEK TOTAL", $m(g("w", "uber"))) + row("UBER REMAINING", $m(left(c.uberRem))) + row("UBER TODAY'S GOAL", $m(left(c.uberDaily), true)) + "</table></div>";
    h += '<div class="card"><b class="t">Month &amp; year</b><table>' + row("MONTHLY GOAL", $m(c.monthGoal)) + row("MONTHLY TOTAL", $m(c.monthTotal)) + row("MONTHLY REMAINING", $m(left(c.monthRem))) +
      row("YEAR GOAL", $m(c.yearGoal)) + row("YEAR TOTAL", $m(c.yearTotal)) + row("YEAR REMAINING", c.yearRem != null && c.yearRem < 0 ? "ahead by " + $m(-c.yearRem) : $m(c.yearRem)) + "</table></div>";
    h += yearRecapHtml("2026");
    h += '<div class="card"><b class="t">Income lines</b><table><tr><th></th><th class="r" style="color:var(--goldt)">Today</th><th class="r" style="color:var(--goldt)">Week</th><th class="r" style="color:var(--goldt)">Month</th><th class="r" style="color:var(--goldt)">Year</th></tr>' + LINES.map(function (l) { var k = "tip:" + l[0], tr = g("y", k) ? '<tr class="fine"><td>\u21b3 of which tips</td><td class="r">' + $m(g("d", k)) + '</td><td class="r">' + $m(g("w", k)) + '</td><td class="r">' + $m(g("m", k)) + '</td><td class="r">' + $m(g("y", k)) + "</td></tr>" : "";
      return "<tr><td>" + l[1] + '</td><td class="r">' + $m(g("d", l[0])) + '</td><td class="r">' + $m(g("w", l[0])) + '</td><td class="r">' + $m(g("m", l[0])) + '</td><td class="r">' + $m(g("y", l[0])) + "</td></tr>" + tr; }).join("") +
      '<tr class="b"><td><b>TOTAL income</b></td><td class="r"><b>' + $m(c.dayGross) + '</b></td><td class="r"><b>' + $m(c.weekTotal) + '</b></td><td class="r"><b>' + $m(c.monthTotal) + '</b></td><td class="r"><b>' + $m(c.yearTotal) + "</b></td></tr></table>" + oldExpNote() + "</div>";
    return h;
  }
  function REST(c) { var h = "";
    h += '<form class="card" id="gl-f-add"><b class="t">Add past entry</b><br><input id="gl-a-date" type="date" value="' + esc(c.t) + '"> <select id="gl-a-line">' + LINES.map(function (l) { return '<option value="' + l[0] + '">' + l[1] + "</option>"; }).join("") + '</select> <input id="gl-a-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="Amount" style="width:120px"> <label style="display:inline"><input type="checkbox" id="gl-a-tip"> tip</label> <input id="gl-a-note" placeholder="Note" style="width:150px"> <button class="btn" type="submit">Add</button></form>';
    h += '<div class="card"><b class="t">Backup &amp; import</b><p class="fine">Everything stays on this device, encrypted. Export a backup regularly.</p><div class="row" style="justify-content:flex-start">' +
      '<button class="btn ghost" id="gl-b-exp">Export encrypted backup</button><button class="btn ghost" id="gl-b-csv">Export CSV (not encrypted)</button>' +
      '<label class="btn ghost">Import CSV / seed / backup<input type="file" id="gl-b-imp" accept=".csv,.json,text/csv,application/json" hidden></label></div><p class="fine" id="gl-imp-msg"></p>' +
      '<p class="fine">CSV format: Date,Category,Service,Amount,Notes (Service uber/lyft; Category Other = PCS, Tips = Cash (or a tip on the Service named), Bonus = Uber, Officiating, VA, Other income). ' + Object.keys(D.entries).length + " entries stored.</p></div>";
    return h;
  }
  function num(v) { var n = Number(String(v == null ? "" : v).replace(/[$,\s]/g, "")); return String(v).trim() !== "" && isFinite(n) ? n : null; }
  /* v75x (Matthew): time each Daily total row was logged, short Central time ("2:41 PM"). Read-only: entries are never rewritten.
     Shown only for entries typed on this device (quick / manual), whose 'at' is the real moment they were logged, and only when that
     moment falls on the entry's own date. Imported rows got a made-up 'at' at import time, so they show a blank time. */
  function entTime(e) { var at = Number(e && e.at); if (!e || !(at > 1e12) || !/^(quick|manual)$/.test(e.source || "")) return "";
    try { var d = new Date(at); if (d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" }) !== e.date) return ""; return d.toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }); } catch (x) { return ""; } }
  if (typeof window !== "undefined") window.__glEntTime = entTime;
  function newId(at) { return String(at) + "-" + Math.random().toString(36).slice(2, 7); }
  /* v75l: read the Goals form into settings. Days left is only re-stamped when its box actually changed,
     so the typed value counts for today and then counts down one per day. */
  var setTimer = null;
  function readGoals() { var s = D.settings;
    [["gl-s-week", "weekOv"], ["gl-s-uber", "uber"], ["gl-s-month", "monthOv"], ["gl-s-year", "year"], ["gl-s-wround", "weekRound"]].forEach(function (p) { var el = document.getElementById(p[0]); if (el) s[p[1]] = num(el.value); });
    var sk = document.getElementById("gl-s-sun"); if (sk) { var su = calc().sun; if (sk.checked) s.workSunDate = su; else if (s.workSunDate === su) s.workSunDate = null; }
    var dy = document.getElementById("gl-s-day"); if (dy) { s.dayOv = num(dy.value); s.dayOvDate = s.dayOv == null ? null : today(); }
    var de = document.getElementById("gl-s-days"); if (de && String(de.value).trim() !== String(paint.daysShown == null ? "" : paint.daysShown)) { paint.daysShown = String(de.value).trim(); var d = num(de.value); var cc = calc(); if (d == null || d === cc.autoD) { s.daysLeft = null; s.daysLeftSet = null; } else if (d !== cc.dLeft) { s.daysLeft = d; s.daysLeftSet = today(); } } }
  function goalsSaved(m) { var x = document.getElementById("gl-set-msg"); if (x) x.textContent = m; }
  function bind() {
    bindTop();
    var fs = document.getElementById("gl-f-set");
    fs.onsubmit = function (e) { e.preventDefault(); clearTimeout(setTimer); readGoals(); paint(); save().then(function () { goalsSaved("Saved."); }); };
    fs.oninput = function () { readGoals(); paintTop(); goalsSaved("Saving\u2026"); clearTimeout(setTimer); setTimer = setTimeout(function () { save().then(function () { goalsSaved("Saved."); }); }, 600); };
    fs.onchange = function () { readGoals(); paintTop(); clearTimeout(setTimer); save().then(function () { goalsSaved("Saved."); }); };
    Array.prototype.forEach.call(document.querySelectorAll("#gl-screen .gl-ovin"), function (el) { el.readOnly = false; el.disabled = false; el.removeAttribute("readonly"); el.removeAttribute("disabled");
      el.addEventListener("touchend", function () { if (document.activeElement !== el) el.focus(); }); });
    bindRest();
    bindFuel();
  }
  var fuelLogFitT = null, fuelLogFitOn = false;
  function fuelLogFit() {
    var log = typeof document !== "undefined" && document.getElementById("gl-fuel-log"), first, cut, h, pad, cs;
    if (!log) return;
    log.style.height = "";
    log.style.maxHeight = "";
    if (!log.children || log.children.length <= 5) return;
    first = log.children[0];
    cut = log.children[5];
    if (!first || !cut || !first.getBoundingClientRect || !cut.getBoundingClientRect) return;
    h = cut.getBoundingClientRect().top - first.getBoundingClientRect().top;
    if (!(h > 0)) return;
    pad = 0;
    try { cs = (typeof getComputedStyle === "function" ? getComputedStyle(log) : null); if (cs) pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0); } catch (e) {}
    log.style.maxHeight = (h + pad) + "px";
    log.style.height = (h + pad) + "px";
  }
  function fuelLogFitSoon() {
    if (fuelLogFitT) clearTimeout(fuelLogFitT);
    fuelLogFitT = setTimeout(function () { fuelLogFitT = null; fuelLogFit(); }, 80);
  }
  function fuelLogFitWatch() {
    if (fuelLogFitOn || typeof window === "undefined" || !window.addEventListener) return;
    fuelLogFitOn = true;
    window.addEventListener("resize", fuelLogFitSoon);
    window.addEventListener("orientationchange", fuelLogFitSoon);
  }
  fuelLogFitWatch();
  function bindFuel() {
    var seed = document.getElementById("gl-fuel-seed"), saveB = document.getElementById("gl-fuel-save"), missOpen = document.getElementById("gl-fuel-miss-open"), missSave = document.getElementById("gl-fuel-miss-save");
    if (seed) seed.onclick = fuelSaveSeed;
    if (saveB) saveB.onclick = fuelSaveFill;
    if (missOpen) missOpen.onclick = function () { fuelMissOpen = !fuelMissOpen; paint(); };
    if (missSave) missSave.onclick = fuelSaveMissing;
    ["gl-fuel-price", "gl-fuel-odo", "gl-fuel-gal"].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener("input", fuelPreview); });
    fuelLogFit();
  }
  /* v76j: flip Working Sunday for this week; the auto day count + today's goal are recalculated right away (a typed Days left for today is cleared) */
  function sunToggle() { var s = D.settings = D.settings || {}, c0 = calc(), on = s.workSunDate !== c0.sun;
    s.workSunDate = on ? c0.sun : null; s.daysLeft = null; s.daysLeftSet = null; snapToday(true);
    if (calc().offToday && s.daySnap && s.daySnap.date === today()) delete s.daySnap; /* Sunday switched back off: $0, never a fixed number */
    var c = calc(); paint.daysShown = String(c.dLeft == null ? "" : c.dLeft);
    if (typeof document !== "undefined" && document.getElementById) { var de = document.getElementById("gl-s-days"); if (de) de.value = paint.daysShown; }
    if (app) { paintTop(); save(); } return on; }
  /* v77.19 (Matthew 10/21): a note on each money entry, typed with Add or tapped later in the list. Text only (escaped on output),
     max 120 characters, saved in the entry inside the existing encrypted backup. Amounts / totals never change. Pure parts tested. */
  var NOTE_MAX = 120;
  function noteClean(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX); }
  function noteSet(entries, k, v) { var e = entries && entries[k]; if (!e) return false; var n = noteClean(v); if ((e.note || "") === n) return false; e.note = n; return true; }
  function noteCell(k, e) { var n = String((e && e.note) || ""); return '<button type="button" class="gl-note" data-note="' + esc(k) + '" aria-label="' + (n ? "Edit note" : "Add a note") + '" style="background:none;border:0;padding:6px 2px;min-height:36px;color:' + (n ? "#e8f3e8" : "#8fa88f") + ';font-size:14px;text-align:left;max-width:220px;overflow-wrap:anywhere;cursor:pointer">' + (n ? esc(n) : "+ note") + "</button>"; }
  if (typeof window !== "undefined") window.__pcsGoalNote = { clean: noteClean, set: noteSet, cell: noteCell, MAX: 120 };
  function bindTop() {
    bindReturnToday(); bindMonthPick();
    var yr = document.getElementById("gl-b-year-recap"); if (yr) yr.onclick = function () { paint.yearRecap = !paint.yearRecap; paintTop(); };
    var sb = document.getElementById("gl-b-sun"); if (sb) sb.onclick = function () { sunToggle(); };
    Array.prototype.forEach.call(document.querySelectorAll("#gl-past [data-day]"), function (b) { b.onclick = function () { var box = document.querySelector("#gl-past .gl-past-scroll") || document.getElementById("gl-past"), top = box ? box.scrollTop : 0; pickDay(b.getAttribute("data-day")); paint(); var next = document.querySelector("#gl-past .gl-past-scroll") || document.getElementById("gl-past"); if (next) { next.scrollTop = top; var on = next.querySelector("[aria-pressed=true]"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" }); } var det = document.getElementById("gl-day-tape") || document.querySelector("#gl-top .card.day .total"); if (det && det.scrollIntoView) det.scrollIntoView({ block: "nearest" }); }; });
    (function () { var box = document.getElementById("gl-past"); if (!box) return; box.onkeydown = function (e) { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; var keys = box.querySelectorAll("[data-day]"); if (!keys.length) return; e.preventDefault(); var i = Array.prototype.indexOf.call(keys, document.activeElement), n = e.key === "ArrowDown" ? Math.min(keys.length - 1, (i < 0 ? -1 : i) + 1) : Math.max(0, i < 0 ? 0 : i - 1); keys[n].focus(); }; })();
    var rc = document.getElementById("gl-b-recalc"); if (rc) rc.onclick = function () { if (!confirm("Recalculate today\u2019s goal from the numbers right now?")) return; snapToday(true); paint(); save(); };
    document.getElementById("gl-b-lock").onclick = function () { lockNow("Locked."); };
    document.getElementById("gl-f-q").onsubmit = function (e) { e.preventDefault(); var a = num(document.getElementById("gl-q-amt").value), l = document.getElementById("gl-q-line").value;
      var tp = num(document.getElementById("gl-q-tip").value);
      if (!(a > 0) && !(tp > 0)) { document.getElementById("gl-q-amt").focus(); return; } var at = Date.now();
      var nb = document.getElementById("gl-q-note"), nt = noteClean(nb ? nb.value : ""); /* v77.19: note goes on the ride line (or the tip if no ride) */
      var ek = paint.editK, ee = ek && D.entries[ek]; paint.editK = null; /* v2.0d.4 (Matthew): Edit updates the same entry in place, no duplicate */
      if (ee) { var main = a > 0 ? a : tp; D.entries[ek] = Object.assign({}, ee, { line: l, amount: Math.round(main * 100) / 100, note: nt, tip: a > 0 || l === "exp" ? undefined : true, editedAt: at });
        if (a > 0 && tp > 0 && l !== "exp") D.entries[newId(at + 1)] = { date: ee.date, line: l, amount: Math.round(tp * 100) / 100, note: "", at: (ee.at || at) + 1, source: "quick", tip: true }; /* a tip typed onto a ride edit is a new tip line */
        a = 0; tp = 0; }
      if (a > 0) D.entries[newId(at)] = { date: today(), line: l, amount: Math.round(a * 100) / 100, note: nt, at: at, source: "quick" };
      if (tp > 0 && l !== "exp") D.entries[newId(at + 1)] = { date: today(), line: l, amount: Math.round(tp * 100) / 100, note: a > 0 ? "" : nt, at: at + 1, source: "quick", tip: true };
      D.lastLine = l; /* v77.25: close the keyboard/9-key pad on Save */ try { kpClose(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (x) {} paint.focusQ = true; paint(); save(); };
    Array.prototype.forEach.call(document.querySelectorAll("#gl-top [data-note]"), function (b) { b.onclick = function () { var k = b.getAttribute("data-note"), e = D.entries[k]; if (!e) return; /* v77.19 */
      var v = typeof prompt === "function" ? prompt("Note for this entry (up to " + NOTE_MAX + " characters):", e.note || "") : null; if (v == null) return; noteSet(D.entries, k, v); paint(); save(); }; });
    Array.prototype.forEach.call(document.querySelectorAll("#gl-top [data-edit]"), function (b) { b.onclick = function () { var k = b.getAttribute("data-edit"), e = D.entries[k]; if (!e) return; /* v2.0d.4: prefill the add row */
      paint.editK = k; var v = function (id, x) { var el = document.getElementById(id); if (el) el.value = x; }, m = (Number(e.amount) || 0).toFixed(2);
      v("gl-q-amt", e.tip ? "" : m); v("gl-q-tip", e.tip ? m : ""); v("gl-q-note", e.note || ""); v("gl-q-line", e.line);
      var g = document.getElementById("gl-q-go"); if (g) g.textContent = "Save edit"; var c = document.getElementById("gl-q-cancel"); if (c) c.style.display = ""; var dl = document.getElementById("gl-q-delete"); if (dl) dl.style.display = ""; /* v2.0m-i: Delete in edit row */
      var f = document.getElementById("gl-f-q"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "center" }); }; });
    (function () { var c = document.getElementById("gl-q-cancel"); if (c) c.onclick = function () { paint.editK = null; paint(); }; })();
    (function () { var dl = document.getElementById("gl-q-delete"); if (dl) dl.onclick = function () { var k = paint.editK; if (!k || !D.entries[k]) return; if (confirm("Delete this entry?")) { paint.editK = null; delete D.entries[k]; paint(); save(); } }; })(); /* v2.0m-i (Matthew): delete a double entry, same removal as Undo */
    Array.prototype.forEach.call(document.querySelectorAll("#gl-top [data-del]"), function (b) { b.onclick = function () { if (confirm("Undo this entry?")) { if (paint.editK === b.getAttribute("data-del")) paint.editK = null; delete D.entries[b.getAttribute("data-del")]; paint(); save(); } }; });
  }
  function bindRest() {
    document.getElementById("gl-f-add").onsubmit = function (e) { e.preventDefault(); var a = num(document.getElementById("gl-a-amt").value), d = document.getElementById("gl-a-date").value;
      if (a == null || !d) return alert("Enter a date and amount."); var at = Date.now();
      D.entries[newId(at)] = { date: d, line: document.getElementById("gl-a-line").value, amount: a, note: document.getElementById("gl-a-note").value.trim(), at: at, source: "manual", tip: document.getElementById("gl-a-tip").checked || undefined }; paint(); save(); };
    document.getElementById("gl-b-exp").onclick = function () { kvGet("vault").then(function (v0) { var v = Object.assign({}, v0, { pw: { iv: v0.pw.iv, w: Array.from(v0.pw.w) }, ct: Array.from(v0.ct) }); download("ledger-backup-" + today() + ".json", JSON.stringify({ pcsLedgerBackup: 1, vault: v }), "application/json"); }); };
    document.getElementById("gl-b-csv").onclick = function () { if (confirm("The CSV is NOT encrypted. Export anyway?")) download("ledger-" + today() + ".csv", toCsv(), "text/csv"); };
    document.getElementById("gl-b-imp").onchange = function (e) { var file = e.target.files[0]; if (!file) return; file.text().then(function (txt) { importText(file.name, txt); }); e.target.value = ""; };
  }
  function download(n, txt, type) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: type })); a.download = n; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  var OUT = { uber: ["", "uber"], lyft: ["", "lyft"], pcs: ["Other", ""], cash: ["Tips", ""], ofc: ["Officiating", ""], va: ["VA", ""], oth: ["Other income", ""], exp: ["Expense", ""] };
  function csvCell(v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv() { return "Date,Category,Service,Amount,Notes\n" + Object.keys(D.entries).map(function (k) { return D.entries[k]; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0); })
      .map(function (e) { var o = e.tip ? ["Tips", e.line] : (OUT[e.line] || ["", e.line]); return [e.date, o[0], o[1], Number(e.amount).toFixed(2), e.note].map(csvCell).join(","); }).join("\n") + "\n"; }
  function parseCsv(t) { var rows = [], r = [], f = "", q = false; for (var i = 0; i < t.length; i++) { var ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { r.push(f); f = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; r.push(f); rows.push(r); r = []; f = ""; } else f += ch; }
    if (f || r.length) { r.push(f); rows.push(r); } return rows.filter(function (x) { return x.join("").trim(); }); }
  function mapLine(cat, svc, note) { cat = String(cat || "").trim().toLowerCase(); svc = String(svc || "").trim().toLowerCase();
    if (svc === "uber" || svc === "lyft") return svc; if (cat === "tips" && /^(pcs|ofc|va|cash)$/.test(svc)) return svc; if (cat === "other income") return "oth"; if (cat === "other" || cat === "pcs") return "pcs"; if (cat === "tips" || cat === "cash") return "cash";
    if (cat === "bonus") return "uber"; if (/offic|football|softball/.test(cat)) return "ofc"; if (cat === "va") return "va"; if (/expense|fuel|gas/.test(cat)) return "exp"; return ""; }
  function fp(e) { return [e.date, e.line + (e.tip ? ":tip" : ""), Number(e.amount).toFixed(2), String(e.note || "").trim()].join("|"); }
  function addMany(list, src) { /* skips exact duplicates (same date, line, amount, note) already stored, so re-importing is safe */
    var have = {}; Object.keys(D.entries).forEach(function (k) { var x = fp(D.entries[k]); have[x] = (have[x] || 0) + 1; });
    var seen = {}, added = 0, dup = 0, base = Date.now();
    list.forEach(function (e, i) { var x = fp(e); seen[x] = (seen[x] || 0) + 1; if (seen[x] <= (have[x] || 0)) { dup++; return; }
      var at = Number(e.at) || base + i; D.entries[newId(at)] = { date: e.date, line: e.line, amount: Math.round(Number(e.amount) * 100) / 100, note: e.note || "", at: at, source: src, tip: e.tip ? true : undefined }; added++; });
    return { added: added, dup: dup };
  }
  function importText(fname, txt) {
    var msg = document.getElementById("gl-imp-msg"), list = [], skipped = 0;
    try {
      if (/^\s*[\[{]/.test(txt)) { var j = JSON.parse(txt);
        if (j && j.pcsLedgerBackup) { var pw = prompt("Password for this backup:"); if (!pw) return; var v = j.vault; v.ct = new Uint8Array(v.ct); if (v.pw) v.pw.w = new Uint8Array(v.pw.w);
          openWithPassword(v, pw).then(function (o) { var d = o.d; var r = addMany(Object.keys(d.entries).map(function (k) { return d.entries[k]; }), "backup");
            if (confirm("Also replace goals with the backup's goals?")) D.settings = d.settings || {}; paint(); save(); document.getElementById("gl-imp-msg").textContent = "Backup: " + r.added + " added, " + r.dup + " duplicates skipped."; })
            .catch(function () { msg.textContent = "Wrong password for that backup."; }); return; }
        Object.keys(j || {}).forEach(function (k) { var e = j[k] || {}; var l = e.line === "ofc" || LINES.concat(EXP).some(function (x) { return x[0] === e.line; }) ? e.line : "";
          if (l && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && isFinite(Number(e.amount))) list.push({ date: e.date, line: l, amount: Number(e.amount), note: e.note, at: e.at, tip: !!e.tip }); else skipped++; });
      } else { var rows = parseCsv(txt), hd = rows.shift().map(function (x) { return x.trim().toLowerCase(); }), ix = function (n) { return hd.indexOf(n); };
        rows.forEach(function (r) { var d = (r[ix("date")] || "").trim(), a = num(r[ix("amount")]), l = mapLine(r[ix("category")], r[ix("service")]);
          if (/^\d{4}-\d{2}-\d{2}$/.test(d) && a != null && l) list.push({ date: d, line: l, amount: a, note: (r[ix("notes")] || "").trim(), tip: String(r[ix("category")] || "").trim().toLowerCase() === "tips" && !!String(r[ix("service")] || "").trim() }); else skipped++; }); }
    } catch (e) { msg.textContent = "Could not read " + fname + ": " + e.message; return; }
    var r = addMany(list, "import"); paint(); save();
    document.getElementById("gl-imp-msg").textContent = fname + ": " + r.added + " added, " + r.dup + " duplicates skipped" + (skipped ? ", " + skipped + " rows not understood" : "") + ".";
  }

  /* ---------- God mode panel: open / close (v75g) ---------- */
  function glOpen() {
    paint.dayPick = null; paint.monthPick = "";
    var ov = document.getElementById("gl-screen"); if (ov) ov.remove();
    if (!document.getElementById("gl-style")) { var st = document.createElement("style"); st.id = "gl-style"; st.textContent = GL_CSS; document.head.appendChild(st); }
    ov = document.createElement("div"); ov.id = "gl-screen";
    ov.style.cssText = "position:fixed;inset:0;z-index:9100;background:#0b1f0b;color:#eef5ee;overflow:auto;-webkit-overflow-scrolling:touch;font:16px/1.35 -apple-system,system-ui,Segoe UI,Roboto,sans-serif";
    ov.innerHTML = '<button type="button" id="gl-close" aria-label="Close Monthly Goal">Close \u2715</button><main id="gl-app"><p class="fine">Loading\u2026</p></main>';
    document.body.appendChild(ov); app = document.getElementById("gl-app");
    document.getElementById("gl-close").onclick = glClose; kpWire(ov);
    lastAct = Date.now();
    idb().then(function () { lockNow(); }).catch(function () { app.innerHTML = '<p class="err">This browser cannot store the ledger (private browsing?).</p>'; });
  }
  function glClose() { paint.dayPick = null; paint.monthPick = ""; kpClose(); kpEl = null; if (D && dek) { try { stamp(D); } catch (e) {} } dek = null; D = null; SY.pw = ""; clearTimeout(SY.t); app = null; var ov = document.getElementById("gl-screen"); if (ov) ov.remove(); }
  if (typeof module !== "undefined" && module.exports) module.exports = { stamp: stamp, merge: merge, packVault: packVault, unpackVault: unpackVault, sealData: sealData, openData: openData, openWithPassword: openWithPassword, kek: kek, wrap: wrap, setYearTotal: setYearTotal, _get: function () { return D; }, migrate: migrate, applySets: applySets, derived: derived, mtd: mtd, _set: function (d) { D = d; }, yearRecap: yearRecap, calc: calc, ytdTotal: ytdTotal, ADJ: ADJ, weeksLeft: weeksLeft, numPad: numPad, kpPress: kpPress, kpBtn: kpBtn, glOpen: glOpen, weekEarned: weekEarned, weekBar: weekBar, sunLine: sunLine, sunToggleHtml: sunToggleHtml, sunToggle: sunToggle, fix76j: fix76j, snapToday: snapToday, howAll: howAll, howToday: howToday, topHtml: topHtml, paint: paint, gsSet: gsSet, gsOn: function () { return GS; }, gsLineTxt: gsLineTxt, syncNow: syncNow, _SY: SY, _dek: function () { return dek; }, _setDek: function (k) { dek = k; }, adoptRemote: adoptRemote, godLink: godLink, syncAtTxt: syncAtTxt, gsBarHtml: gsBarHtml, restoreScreen: restoreScreen, lockNow: lockNow, firstRun: firstRun, pinScreen: pinScreen, _setApp: function (a) { app = a; }, saveLocal: function () { return save(true); } };
  window.__pcsGoalOpen = glOpen; window.__pcsGoalSyncOn = function () { return GS; }; window.__pcsGoalGodLink = godLink; window.__pcsGoalClose = glClose; window.__pcsGoalFirstRun = firstRun; window.__pcsGoalPinScreen = pinScreen;
  document.addEventListener("click", function (e) { var t = e.target.closest ? e.target.closest("[data-god-menu=goal]") : null; if (t) { e.stopPropagation(); glOpen(); } }, true);
})();
