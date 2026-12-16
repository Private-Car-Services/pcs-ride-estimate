/* v2.0m-ei FIX 5 (Matthew 12/16, iPad Goal sheet Fuel: "Still no cursor here."): the boxes filled by an on-screen number pad
   are read-only (inputmode="none"), and iPad never draws a caret in a read-only box; the meter pad CSS also hides the caret.
   So the app draws it: a blinking caret right after the digits (also when the box is empty) in the box the pad is filling now,
   plus the v2.0m-eg 3px #16a34a focus ring. It moves to whichever box the pad fills, and goes away when the pad closes (Done).
   Display only: values, pad behaviour, readonly / inputmode and layout are untouched (the caret is a fixed overlay, pointer-events none).
   Covered: Goal sheet pad #gl-kp (fuel Price / Current odometer / Gallons, missing-receipt boxes, ride amount / tip, PIN boxes,
   every money box marked data-kp); driver meter pad #meter-pad (custom tip, amount collected / cash received);
   driver odometer pads .num-pad (start / end / stale end odometer); inspection + God "Correct odometer" pads .pcs-odopad. */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined" || window.pcsPadCaret) return;
  var cur = null, caret = null, ringed = null, timer = 0;
  function visible(el) { if (!el || !el.isConnected) return false; var r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; var cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.display !== "none"; }
  function shownPad(p) { return p && visible(p); }
  function goalActive() {
    var kp = document.getElementById("gl-kp"); if (!kp || kp.style.display === "none" || !visible(kp)) return null;
    var ov = document.getElementById("gl-screen"); if (!ov) return null;
    var lbl = (document.getElementById("gl-kp-lbl") || {}).textContent || "";
    var list = [].slice.call(ov.querySelectorAll("input[data-kp]")).filter(visible);
    if (!list.length) return null;
    var marked = list.filter(function (x) { return x.hasAttribute("data-pcs-kp-cur"); }); if (marked.length) return marked[0];
    var byLbl = lbl ? list.filter(function (x) { return (x.getAttribute("aria-label") || x.getAttribute("placeholder") || "") === lbl; }) : [];
    var pool = byLbl.length ? byLbl : list;
    if (pool.indexOf(lastGoal) >= 0) return lastGoal;
    var ae = document.activeElement; if (pool.indexOf(ae) >= 0) return ae;
    return pool.length === 1 ? pool[0] : (byLbl.length ? byLbl[0] : null);
  }
  var lastGoal = null;
  function remember(e) {
    var t = e.target; if (!t || !t.closest) return;
    var inp = t.closest("input"); if (inp && inp.hasAttribute("data-kp")) { lastGoal = inp; return; }
    /* a tap on the label of a pad box */
    var lab = t.closest("label"); if (lab) { var i2 = lab.querySelector("input[data-kp]"); if (i2) lastGoal = i2; }
  }
  function meterActive() {
    var pad = document.getElementById("meter-pad"); if (!shownPad(pad)) return null;
    var on = document.querySelector("input[data-pad].pad-on"); if (on && visible(on)) return on;
    var amt = document.getElementById("meter-other-amount"); return amt && visible(amt) ? amt : null;
  }
  function npadActive() {
    var pads = document.querySelectorAll(".num-pad[data-npad-for]");
    for (var i = 0; i < pads.length; i++) { if (!shownPad(pads[i])) continue; var inp = document.getElementById(pads[i].getAttribute("data-npad-for")); if (inp && visible(inp)) return inp; }
    return null;
  }
  function odoActive() {
    var pads = document.querySelectorAll(".pcs-odopad");
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i]; if (!shownPad(p)) continue;
      var box = p.closest("[data-odopad-box]") || p.closest("form"); var inp = box ? box.querySelector("input[data-odopad-in]") : null;
      if (inp && visible(inp)) return inp;
    }
    return null;
  }
  function active() { try { return goalActive() || meterActive() || npadActive() || odoActive(); } catch (e) { return null; } }
  function css() {
    if (!document.head || document.getElementById("pcs-pad-caret-css")) return;
    var st = document.createElement("style"); st.id = "pcs-pad-caret-css";
    st.textContent = ".pcs-padcaret-on{outline:3px solid #16a34a!important;outline-offset:1px!important;box-shadow:0 0 0 6px rgba(34,197,94,.38)!important;border-color:#16a34a!important}" +
      "#pcs-pad-caret{position:fixed;width:2px;margin:0;padding:0;border:0;pointer-events:none;z-index:2147483000;background:#111;animation:pcs-pad-blink 1.06s steps(1,end) infinite}" +
      "@keyframes pcs-pad-blink{0%,55%{opacity:1}56%,100%{opacity:0}}";
    document.head.appendChild(st);
  }
  var cv = null;
  function textWidth(inp, txt, cs) {
    if (!cv) cv = document.createElement("canvas"); var c = cv.getContext("2d");
    c.font = cs.font && cs.font !== "" ? cs.font : (cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily);
    try { c.letterSpacing = cs.letterSpacing && cs.letterSpacing !== "normal" ? cs.letterSpacing : "0px"; } catch (e) {}
    return c.measureText(txt).width;
  }
  function shownText(inp) {
    var v = String(inp.value || "");
    if (inp.type === "password") { var n = v.length, s = ""; for (var i = 0; i < n; i++) s += "\u2022"; return s; }
    return v;
  }
  function place() {
    var inp = cur; if (!inp) return;
    var cs = getComputedStyle(inp), r = inp.getBoundingClientRect();
    var bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
    var pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    var txt = shownText(inp), tw = txt ? textWidth(inp, txt, cs) : 0;
    var innerL = r.left + bl + pl, innerW = r.width - bl - br - pl - pr;
    var ta = cs.textAlign; if (ta === "start") ta = cs.direction === "rtl" ? "right" : "left";
    var x;
    if (ta === "center") x = tw > innerW ? innerL + innerW : innerL + (innerW - tw) / 2 + tw;
    else if (ta === "right" || ta === "end") x = innerL + innerW;
    else x = innerL + tw - (inp.scrollLeft || 0);
    x = Math.min(Math.max(x, innerL), innerL + innerW - 2) + 1;
    var fs = parseFloat(cs.fontSize) || 16, h = Math.min(r.height - bt - bb - 4, Math.round(fs * 1.15));
    var y = r.top + bt + ((r.height - bt - bb) - h) / 2;
    caret.style.left = Math.round(x) + "px"; caret.style.top = Math.round(y) + "px"; caret.style.height = Math.round(h) + "px";
    var col = cs.color || "#111"; caret.style.background = col;
    /* hide when the box is scrolled out of view or covered */
    var clip = false, p = inp.parentNode;
    while (p && p !== document.body && p.nodeType === 1) { var pc = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(pc.overflowY + pc.overflowX)) { var pr2 = p.getBoundingClientRect(); if (r.bottom < pr2.top || r.top > pr2.bottom || r.right < pr2.left || r.left > pr2.right) { clip = true; break; } } p = p.parentNode; }
    var dsp = clip ? "none" : "block"; if (caret.style.display !== dsp) caret.style.display = dsp;
  }
  function setRing(inp) {
    if (ringed && ringed !== inp) ringed.classList.remove("pcs-padcaret-on");
    if (inp && !inp.classList.contains("pcs-padcaret-on")) inp.classList.add("pcs-padcaret-on");
    ringed = inp;
  }
  function tick() {
    css();
    var a = active();
    if (a !== cur) { cur = a; if (caret) { caret.style.animation = "none"; void caret.offsetWidth; caret.style.animation = ""; } }
    if (!cur) { if (caret && caret.style.display !== "none") caret.style.display = "none"; setRing(null); return; }
    if (!caret) { caret = document.createElement("div"); caret.id = "pcs-pad-caret"; caret.setAttribute("aria-hidden", "true"); document.body.appendChild(caret); }
    setRing(cur); place();
  }
  function start() {
    css();
    ["pointerdown", "touchstart", "mousedown", "focusin", "click"].forEach(function (t) { document.addEventListener(t, remember, true); });
    timer = setInterval(tick, 120);
    /* childList only: tick itself writes class / style, so watching attributes would loop forever */
    try { new MutationObserver(function () { tick(); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
    document.addEventListener("input", function () { tick(); }, true);
    window.addEventListener("scroll", function () { if (cur) place(); }, true);
    window.addEventListener("resize", function () { if (cur) place(); });
    tick();
  }
  window.pcsPadCaret = { active: active, current: function () { return cur; }, tick: tick };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();

