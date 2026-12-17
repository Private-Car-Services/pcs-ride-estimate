/* PCS native (App Store) build switches. Load BEFORE app.js on rider pages. On the web (no Capacitor) nothing changes.
   v2.0m-ca (App Store review build, Nov 17 2026):
   - isNativeApp() = running inside the Capacitor iOS app (window.Capacitor.isNativePlatform()).
   - In the app: the "Starter" header label is removed. The web pages keep their current text.
   - Folder links (policies/, signup/) become .../index.html in the app: Capacitor serves its root index.html for any
     path without a file extension, so "policies/" would open the app instead of the Terms page. This is what keeps the
     sign-up page's Privacy / Terms / SMS links working in the app (app/signup loads this file for that reason only).
   - No links to the public website are added (Harry r2). The only web address the app needs for Apple is the privacy policy:
     inside the app "Terms and Policies" opens the bundled copy (policies/index.html#privacy); the public URL is entered in
     App Store Connect (apple-launch/LISTING.md), because Apple requires a privacy policy link in both places (5.1.1(i)). */
(function (w) {
  "use strict";
  var C = w.Capacitor;
  var native = false;
  try { native = !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform()); } catch (e) { native = false; }

  /* "policies/#terms" -> "policies/index.html#terms" (same-origin folder links only) */
  function fileHref(href, base) {
    var raw = String(href || "");
    if (!raw || raw.charAt(0) === "#" || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw;
    var u;
    try { u = new URL(raw, base); } catch (e) { return raw; }
    if (!/\/$/.test(u.pathname)) return raw;
    u.pathname += "index.html";
    return u.href;
  }

  function tidy(doc) {
    if (!native || !doc || !doc.querySelectorAll) return 0;
    var n = 0, i, els;
    els = doc.querySelectorAll(".starter-flag");
    for (i = 0; i < els.length; i += 1) { if (els[i].parentNode) { els[i].parentNode.removeChild(els[i]); n += 1; } }
    els = doc.querySelectorAll('a[target="_blank"]'); /* in-app pages (Terms) open inside the app, not in a dead browser tab */
    for (i = 0; i < els.length; i += 1) { if (!/^[a-z]+:/i.test(els[i].getAttribute("href") || "")) { els[i].removeAttribute("target"); n += 1; } }
    return n;
  }

  w.PCS_NATIVE = {
    isNativeApp: function () { return native; },
    fileHref: fileHref,
    tidy: tidy
  };
  if (!native) return;
  try { w.document.documentElement.classList.add("pcs-native"); } catch (e) {}
  tidy(w.document);
  try { w.document.addEventListener("DOMContentLoaded", function () { tidy(w.document); }); } catch (e) {}
  try {
    w.document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      var href = a.getAttribute("href"), fixed = fileHref(href, w.location.href);
      if (fixed !== href) a.setAttribute("href", fixed);
    }, true);
  } catch (e) {}
})(typeof window !== "undefined" ? window : this);
