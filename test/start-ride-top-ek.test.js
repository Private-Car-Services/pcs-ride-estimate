/* v2.0m-ek (Matthew 12/17): at the pickup, "You're at the pickup" + "Rider is in – start the ride" move up inside the
   ride card, directly under the green status box and directly above the "Rider:" line. The rest of the lower block
   (Open in Apple Maps (optional), Back to the list, Cancel ride) stays where it is. Same button id and handler.
   Runs the real scheduledRidesCard() from app/app.js in a vm with stub helpers. No network, no browser, no jsdom. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const APP = R("app/app.js");

function grab(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker); assert.ok(i >= 0, "missing " + startMarker);
  const j = src.indexOf(endMarker, i); assert.ok(j > i, "missing " + endMarker);
  return src.slice(i, j + endMarker.length);
}

const RIDE = { id: "ride1", start: "2026-12-17T10:00", pickup: "Pickup St", dropoff: "Drop St", rider: "Rider A", riderPhone: "+10000000000", stopsGeo: [] };

function card(opts) {
  opts = opts || {};
  const fn = grab(APP, "  function scheduledRidesCard() {", "\n  }\n");
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const ctx = {
    ROLE: "driver", signedIn: () => true, state: { meter: opts.meter || null, schedEst: {} },
    myAssignedScheduled: () => [RIDE],
    schedTripNow: () => (opts.phase ? { id: RIDE.id, phase: opts.phase } : null),
    schedEstSetFare: () => false, schedEstSaved: () => ({ text: "Estimate text" }),
    prepaidOf: () => (opts.prepaid === false ? null : { invoiceNo: "000000" }),
    prepaidBadgeHtml: (pp) => (pp ? '<p class="pcs-prepaid-badge">STATUS BOX</p>' : ""),
    rateOvOf: () => !!opts.rateOv, rateOvBadgeHtml: () => '<p class="meter-contract">RATE BOX</p>',
    schedDayLabel: () => " · TODAY", prettyScheduleWhen: () => "WHEN",
    schedRiderLineHtml: () => '<p id="sched-rider-line"><strong>Rider:</strong> Rider A</p>',
    schedBillHostHtml: () => '<div class="sched-bill-host">INVOICE BOX</div>',
    SCHED_LBL: "", SCHED_BTN_BIG: "BIG", SCHED_BTN_2: "TWO",
    schedStopsHtml: () => "", schedEditHtml: () => "", meterCashAllowed: () => false,
    folDriverBtnHtml: () => '<div id="fol">TEXT LINK</div>',
    schedNavUrl: () => "maps://x", navButtonPcsHtml: () => "NAVBTN", schedTurnHtml: () => "",
    navTestOn: () => false, schedPickupStatusText: () => "I'm at the pickup",
    drvCancelBtnHtml: () => '<button type="button" class="btn danger">Cancel ride</button>',
    schedPaidHtml: () => "", schedAppPaid: () => false, schedTooEarly: () => false, schedHeadOpensAt: () => "",
    meterShown: () => true, meterSetFareOk: () => false, money: (c) => String(c),
    schedSecHtml: (n, cards) => '<section id="sched-sec">' + cards + "</section>",
    esc,
  };
  vm.createContext(ctx);
  vm.runInContext(fn + "\nthis.card = scheduledRidesCard;", ctx);
  return ctx.card();
}
const at = (html, needle) => { const i = html.indexOf(needle); assert.ok(i >= 0, "missing: " + needle); return i; };

test("at the pickup (prepaid / Square invoice ride): status box, then start block, then Rider, Invoice, Pickup", () => {
  const h = card({ phase: "arrived" });
  const order = ["Assigned to you", "STATUS BOX", "sched-start-top", "You\u2019re at the pickup", 'id="sched-begin"', 'id="sched-rider-home"', "INVOICE BOX", "Pickup:"].map((n) => at(h, n));
  for (let i = 1; i < order.length; i++) assert.ok(order[i - 1] < order[i], "order broken at step " + i);
  assert.ok(at(h, 'id="sched-begin"') < at(h, 'id="sched-rider-line"'));
  assert.equal(h.split('id="sched-begin"').length - 1, 1, "start button appears once");
  assert.equal(h.split("You\u2019re at the pickup").length - 1, 1, "heading appears once");
});

test("at the pickup (normal ride, no status box): start block sits after the date and above Rider", () => {
  const h = card({ phase: "arrived", prepaid: false });
  assert.ok(h.indexOf("STATUS BOX") < 0);
  assert.ok(at(h, "WHEN") < at(h, "sched-start-top"));
  assert.ok(at(h, 'id="sched-begin"') < at(h, 'id="sched-rider-line"'));
});

test("rate-locked ride: start block sits under the status boxes and above Rider", () => {
  const h = card({ phase: "arrived", rateOv: true });
  assert.ok(at(h, "STATUS BOX") < at(h, "RATE BOX"));
  assert.ok(at(h, "RATE BOX") < at(h, "sched-start-top"));
  assert.ok(at(h, 'id="sched-begin"') < at(h, 'id="sched-rider-line"'));
});

test("start block keeps the green box look and the same button id, data and style", () => {
  const h = card({ phase: "arrived" });
  const box = h.slice(at(h, '<div class="sched-trip sched-start-top"'), at(h, 'id="sched-rider-home"'));
  assert.match(box, /background:#ecfdf5;border:2px solid #0b6b3a;border-radius:12px;padding:10px;margin:8px 0/);
  assert.match(box, /<p style="margin:0 0 6px;font-weight:800;color:#0b3d23">You\u2019re at the pickup<\/p>/);
  assert.match(box, /<button type="button" id="sched-begin" data-sched-id="ride1" style="BIG">Rider is in \u2013 start the ride<\/button>/);
});

test("lower block keeps Back to the list, Cancel ride and Apple Maps in the same order, without the heading or start button", () => {
  const h = card({ phase: "arrived" });
  const low = h.slice(at(h, '<div class="sched-trip" id="sched-trip"'));
  assert.ok(low.indexOf("sched-begin") < 0 && low.indexOf("You\u2019re at the pickup") < 0);
  const a = at(low, "Open in Apple Maps (optional)"), b = at(low, "Back to the list (ride stays scheduled)"), c = at(low, "Cancel ride");
  assert.ok(a < b && b < c);
  assert.ok(at(h, "TEXT LINK") < at(h, '<div class="sched-trip" id="sched-trip"'));
});

test("on the way to the pickup: unchanged, heading and I'm at the pickup button stay in the lower block", () => {
  const h = card({ phase: "pickup" });
  assert.ok(h.indexOf("sched-start-top") < 0 && h.indexOf("sched-begin") < 0);
  const low = h.slice(at(h, '<div class="sched-trip" id="sched-trip"'));
  assert.ok(at(low, "On the way to the pickup") < at(low, 'id="sched-arrived"'));
});

test("not in a trip: no start block", () => {
  const h = card({});
  assert.ok(h.indexOf("sched-start-top") < 0 && h.indexOf("sched-begin") < 0);
});

test("start button handler is unchanged: sched-begin click disables it and calls schedBegin with its ride id", () => {
  const bind = grab(APP, '    var beg = document.getElementById("sched-begin");', "});");
  assert.equal(bind.replace(/\s+/g, " "), ' var beg = document.getElementById("sched-begin"); if (beg) beg.addEventListener("click", function () { beg.disabled = true; schedBegin(beg.getAttribute("data-sched-id")); });');
});

test("version is v2.0m-ek", () => {
  /* v2.0m-el: accepts v2.0m-ek or any later version (the app's own pcsVersionCmp) */
  const vbox = { window: {}, document: { readyState: "loading", addEventListener() {} } };
  vbox.window.window = vbox.window; vbox.window.addEventListener = function () {}; vbox.window.document = vbox.document;
  vbox.setInterval = function () {}; vbox.setTimeout = function () {}; vbox.clearInterval = function () {};
  vm.createContext(vbox);
  vm.runInContext(R("app/version.js"), vbox);
  const v = (/^  var APP_VERSION = "([^"]+)"/m.exec(R("app/version.js")) || [])[1];
  assert.ok(v && vbox.window.pcsVersionCmp(v, "v2.0m-ek") >= 0, "app/version.js: " + v);
});
