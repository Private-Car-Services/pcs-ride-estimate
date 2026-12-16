/* v2.0m-ei (Matthew 12/16): a show / hide eye on EVERY password and PIN box (driver, rider, God mode, Goal sheet, sign-up pages).
   Tap the eye: the box shows what was typed (type=text); tap again: hidden (type=password). Starts hidden. The eye sits inside the
   right edge of the box (44 x 44 tap target), never takes the focus, never clears the box, keeps the cursor where it was, and leaves
   autofill alone (same box, same id / name / autocomplete). Boxes drawn later (screen redraws) get their eye automatically. */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined" || window.pcsPwEye) return;
  var EYE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  function css() {
    if (!document.head || document.getElementById("pcs-pw-eye-css")) return;
    var st = document.createElement("style"); st.id = "pcs-pw-eye-css";
    st.textContent = ".pcs-eye-wrap{position:relative;max-width:100%;vertical-align:middle}" +
      ".pcs-eye-wrap>input.pcs-eye-in{padding-right:48px!important;box-sizing:border-box}" +
      ".pcs-eye-btn{position:absolute;top:50%;right:0;transform:translateY(-50%);width:44px;height:44px;min-width:44px;min-height:44px;margin:0!important;padding:0!important;" +
      "border:0!important;background:transparent!important;box-shadow:none!important;color:#5b6470;display:flex;align-items:center;justify-content:center;cursor:pointer;" +
      "touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:2;border-radius:8px}" +
      ".pcs-eye-btn:focus{outline:none}.pcs-eye-btn svg{display:block;pointer-events:none}";
    document.head.appendChild(st);
  }
  function paint(btn, shown) {
    btn.innerHTML = shown ? EYE_OFF : EYE;
    btn.setAttribute("aria-label", shown ? "Hide password" : "Show password");
    btn.setAttribute("aria-pressed", shown ? "true" : "false");
  }
  function toggle(inp, btn) {
    var shown = inp.type === "password", s = null, e = null;
    try { s = inp.selectionStart; e = inp.selectionEnd; } catch (x) {}
    var hadFocus = document.activeElement === inp;
    inp.type = shown ? "text" : "password";
    inp.setAttribute("data-pcs-eye", shown ? "shown" : "hidden");
    paint(btn, shown);
    if (hadFocus) {
      try { inp.focus({ preventScroll: true }); } catch (x) {}
      if (s != null) { try { inp.setSelectionRange(s, e); } catch (x2) {} }
    }
  }
  function wire(inp) {
    if (!inp || inp.hasAttribute("data-pcs-eye") || !inp.parentNode) return;
    if (inp.type !== "password") return;
    inp.setAttribute("data-pcs-eye", "hidden");
    var cs = null; try { cs = window.getComputedStyle(inp); } catch (x) {}
    var hidden = cs && cs.display === "none";
    var wrap = document.createElement("span"); wrap.className = "pcs-eye-wrap";
    var w = inp.style.width || "";
    var block = !hidden && ((cs && cs.display === "block") || w === "100%" || (!w && cs && cs.display !== "inline-block" && inp.parentNode && inp.parentNode.tagName === "LABEL") || (!w && cs && cs.width && inp.parentNode && inp.parentNode.clientWidth && Math.abs(parseFloat(cs.width) - inp.parentNode.clientWidth) < 4));
    wrap.style.display = hidden ? "none" : (block ? "block" : "inline-block");
    if (!block && w && w !== "100%") { wrap.style.width = w; inp.style.width = "100%"; }
    else if (block) { wrap.style.width = w && w !== "100%" ? w : "100%"; if (w && w !== "100%") inp.style.width = "100%"; }
    var hadFocus = document.activeElement === inp, s = null, e = null;
    try { s = inp.selectionStart; e = inp.selectionEnd; } catch (x) {}
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    inp.classList.add("pcs-eye-in");
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "pcs-eye-btn"; btn.tabIndex = -1;
    if (inp.id) btn.setAttribute("data-eye-for", inp.id);
    paint(btn, false);
    var keep = function (ev) { ev.preventDefault(); }; /* the box keeps its focus and cursor */
    btn.addEventListener("pointerdown", keep); btn.addEventListener("mousedown", keep);
    btn.addEventListener("touchstart", function (ev) { ev.stopPropagation(); }, { passive: true });
    btn.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); toggle(inp, btn); });
    wrap.appendChild(btn);
    if (hadFocus) { try { inp.focus({ preventScroll: true }); if (s != null) inp.setSelectionRange(s, e); } catch (x) {} }
    /* someone hides / shows the box itself later (e.g. a PIN box): the eye follows */
    try { new MutationObserver(function () { var d = inp.style.display; wrap.style.display = d === "none" ? "none" : (block ? "block" : "inline-block"); }).observe(inp, { attributes: true, attributeFilter: ["style"] }); } catch (x) {}
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === "INPUT") { wire(root); return; }
    Array.prototype.forEach.call(root.querySelectorAll('input[type="password"]:not([data-pcs-eye])'), wire);
  }
  window.pcsPwEye = { scan: scan, wire: wire, toggle: function (inp) { var b = inp && inp.parentNode && inp.parentNode.querySelector(".pcs-eye-btn"); if (b) toggle(inp, b); } };
  function start() {
    css(); scan(document.body);
    try {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) { var a = list[i].addedNodes; for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) scan(a[j]); }
      }).observe(document.body || document.documentElement, { childList: true, subtree: true });
    } catch (x) {}
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
