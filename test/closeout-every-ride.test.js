/* v3.0d (Matthew 12/31): after End ride EVERY ride shows the close-out with fare, Total plus tax, Tip, Grand total,
   and payment status. Trip 1 of 2 stays on screen; Done goes home; paid only from Square or the cash flow. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const SRC = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const PAY = "https://app.squareup.com/pay-invoice/invtmp:2a800252-5ba3-4c7a-923b-9a5e164075ff";

function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} },
    appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return ""; },
    removeAttribute: function () {}, remove: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
}

function loadApp() {
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2022, carSeats: 6, carMake: "Chevrolet", carModel: "Suburban", carPlate: "ABC1234", carColor: "Black", carPhoto: "data:image/jpeg;base64,/9j/4AAQSkZJRg==", name: "Matthew Wragge" })
  };
  const writes = [];
  const appEl = Object.assign(el(), { innerHTML: "", contains: function () { return false; }, children: [], firstChild: null });
  const sandbox = {
    console: console, Date: Date, Math: Math, Intl: Intl, JSON: JSON, Promise: Promise,
    Number: Number, String: String, Object: Object, Array: Array, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat,
    RegExp: RegExp, Error: Error, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, URL: URL,
    setTimeout: function () { return 0; }, clearTimeout: function () {}, setInterval: function () { return 0; }, clearInterval: function () {},
    requestAnimationFrame: function () { return 0; }, cancelAnimationFrame: function () {},
    navigator: { userAgent: "test", geolocation: null, maxTouchPoints: 0, language: "en-US" },
    location: { search: "", hostname: "localhost", href: "http://localhost/app/driver/", protocol: "http:", hash: "", pathname: "/app/driver/", replace: function () {} },
    history: { pushState: function () {}, replaceState: function () {}, back: function () {}, state: null },
    localStorage: { getItem: function (k) { return store[k] == null ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    sessionStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    addEventListener: function () {}, removeEventListener: function () {},
    fetch: function (url, opts) {
      const m = (opts && opts.method) || "GET";
      if (m !== "GET") writes.push({ url: String(url), method: m, body: opts && opts.body ? JSON.parse(opts.body) : null });
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(null); }, text: function () { return Promise.resolve("null"); } });
    },
    PCS_SYNC: { databaseURL: "https://example.test" },
    document: {
      readyState: "complete", currentScript: { src: "" }, visibilityState: "visible",
      getElementById: function (id) { return id === "app" ? appEl : null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; },
      addEventListener: function () {}, createElement: el,
      body: { getAttribute: function (n) { return n === "data-app" ? "driver" : ""; }, style: {}, appendChild: function () {}, classList: el().classList },
      head: el(), documentElement: el()
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: "app.js" });
  const st = sandbox.__pcsSchedMeter.state();
  st.rosterStatus = "approved"; st.milesNeedStart = false;
  return { box: sandbox, st: st, writes: writes, html: sandbox.__pcsEndedPaid.html, close: sandbox.__pcsCloseout, end: sandbox.__pcsSchedMeter.end, screen: sandbox.__pcsSchedMeter.screen };
}

const LINES_688 = [
  { name: "Trip 1", note: "6:15 PM · From 3021 Spring Branch Rd, Montgomery, TX to 25010 Fort Augusta Dr, Spring, TX · $13.75 base + 29 mi × $1.38 · tax $4.43", amountCents: 5377, taxCents: 443, totalCents: 5820 },
  { name: "Trip 2", note: "11:00 PM · From 25010 Fort Augusta Dr, Spring, TX to 3021 Spring Branch Rd, Montgomery, TX · $17.19 base + 29 mi × $1.43 · tax $4.84", amountCents: 5866, taxCents: 484, totalCents: 6350 },
  { name: "Extra passenger", note: "2 × $5.00", amountCents: 1000, taxCents: 83, totalCents: 1083 }
];

function ride688(extra) {
  return Object.assign({
    id: "D1F7C27C-C1C9-4206-8A57-5A3ED1D37643", title: "PCS Pick up Amanda Lynn for event", rider: "Pick up Amanda Lynn for event",
    pickup: "3021 Spring Branch Rd, Montgomery, TX", dropoff: "25010 Fort Augusta Dr, Spring, TX",
    start: "2026-12-31T18:15:00-06:00", end: "2026-12-31T19:30:00-06:00", status: "assigned",
    assignedDriverId: "mwragge_privatetaxiservices_net", assignedDriverName: "Matthew Wragge",
    prepaid: false, prepaidInvoiceNo: "000688", invoiceNo: "000688",
    sqInvoice: { number: "000688", paid: false, status: "UNPAID", public_url: PAY, totalCents: 13253, lineItems: LINES_688 }
  }, extra || {});
}
function ride688b(extra) {
  return Object.assign(ride688({
    id: "D1F7C27C-TRIP2-000688", pickup: "25010 Fort Augusta Dr, Spring, TX", dropoff: "3021 Spring Branch Rd, Montgomery, TX",
    start: "2026-12-31T23:00:00-06:00", end: "2026-12-31T23:59:00-06:00"
  }), extra || {});
}
function meterEnded(extra) {
  const now = Date.now();
  return Object.assign({
    v: 1, code: "KSEUUGZB", status: "ended", startedAt: now - 46 * 60000, endedAt: now, minutes: 46,
    metered: false, schedId: "D1F7C27C-C1C9-4206-8A57-5A3ED1D37643", schedMeter: false,
    tier: "night", tierLabel: "Night Trip", perMileCents: 138, baseCents: 1513, includedMiles: 1, waitCentsPerMin: 40,
    minCents: 1513, stepCents: 25, taxRate: 0.0825, miles: 28.86, waitMin: 5,
    fare: { base: 1513, miles: 28.86, includedMiles: 1, afterMiles: 27.86, mileCents: 3845, waitMin: 5, waitCents: 200, sub: 5575, tax: 460, total: 6035, setFare: false },
    pay: { status: "unpaid" }, driverId: "mwragge_privatetaxiservices_net", driverName: "Matthew Wragge"
  }, extra || {});
}
function cashMeter(extra) {
  const now = Date.now();
  return Object.assign({
    v: 1, code: "CASH0001", status: "ended", startedAt: now - 20 * 60000, endedAt: now, minutes: 20,
    metered: true, meterKind: "cash",
    tier: "day", tierLabel: "Day Trip", perMileCents: 110, baseCents: 1210, includedMiles: 1, waitCentsPerMin: 40,
    minCents: 1210, stepCents: 25, taxRate: 0.0825, miles: 8, waitMin: 0,
    fare: { base: 1210, miles: 8, includedMiles: 1, afterMiles: 7, mileCents: 770, waitMin: 0, waitCents: 0, sub: 1980, tax: 163, total: 1980, cashDiscCents: 163, cashFareShownCents: 1980, setFare: false },
    pay: { status: "unpaid" }, driverId: "mwragge_privatetaxiservices_net"
  }, extra || {});
}

test("paid invoice close-out shows Paid by invoice #N, amounts, Total plus tax / Tip / Grand total, Done, no charge", function () {
  const a = loadApp();
  const rides = [ride688({ prepaid: true, prepaidAmountCents: 12243, prepaidTaxCents: 1010, sqInvoice: { number: "000688", paid: true, status: "PAID", totalCents: 13253, subtotalCents: 12243, taxCents: 1010, tipCents: 0, paidTotalCents: 13253, lineItems: LINES_688, receipt_url: "https://squareup.com/receipt/preview/X" } })];
  const M = meterEnded({ status: "paid", prepaid: { invoiceNo: "000688", amountCents: 12243, taxCents: 1010, squarePaid: true },
    pay: { status: "paid_other", method: "square_invoice", prepaid: true, invoiceNo: "000688", squareInvoicePaid: true, amountCents: 13253, tipCents: 0, paidTotalCents: 13253 } });
  const html = a.html(M, rides);
  assert.ok(html.indexOf("Paid by invoice #000688") >= 0, html);
  assert.ok(html.indexOf("Total plus tax") >= 0 && html.indexOf("Tip") >= 0 && html.indexOf("Grand total") >= 0);
  assert.ok(html.indexOf("$132.53") >= 0);
  assert.ok(html.indexOf("Nothing to collect") >= 0);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
  assert.equal(html.indexOf('id="meter-pay"'), -1);
  assert.equal(html.indexOf("God mode"), -1);
});

test("unpaid invoice single trip shows invoice number, total, Pay now from public_url, and normal options", function () {
  const a = loadApp();
  const rides = [ride688()];
  const html = a.html(meterEnded(), rides);
  assert.ok(/Ride ended/.test(html));
  assert.ok(html.indexOf("Invoice #000688") >= 0);
  assert.ok(html.indexOf("Unpaid") >= 0);
  assert.ok(html.indexOf("$132.53") >= 0);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Mark paid another way") >= 0);
  assert.ok(html.indexOf("Total plus tax") >= 0 && html.indexOf("Tip") >= 0 && html.indexOf("Grand total") >= 0);
  const n = a.close.numbers(meterEnded());
  a.st.scheduledRides = rides; a.st.meter = meterEnded();
  const n2 = a.close.numbers(a.st.meter);
  assert.equal(n2.invoiceNo, "000688");
  assert.equal(n2.invoiceTotalCents, 13253);
  assert.equal(n2.paid, false);
  assert.equal(n2.payUrl, PAY);
  assert.equal(n2.tipCents, null);
});

test("shared invoice trip 1 of 2 stays on the close-out with this trip's numbers; Done does not mark paid", function () {
  const a = loadApp();
  const t1 = ride688({ status: "assigned" });
  const t2 = ride688b({ status: "assigned" });
  a.st.scheduledRides = [t1, t2];
  const M = meterEnded({ status: "running", pay: { status: "none" } });
  a.st.meter = M;
  a.end();
  assert.ok(a.st.meter, "close-out stays open");
  assert.equal(a.st.meter.status, "ended");
  assert.equal(a.st.meter.pay.status, "trip_done");
  assert.equal(a.st.meter.pay.tripN, 1);
  assert.equal(a.st.meter.pay.tripOf, 2);
  const html = a.screen();
  assert.ok(html.indexOf("Trip 1 of 2") >= 0, html);
  assert.ok(html.indexOf("Invoice #000688") >= 0);
  assert.ok(html.indexOf("$13.75") >= 0);
  assert.ok(html.indexOf("$58.20") >= 0);
  assert.ok(html.indexOf("$10.83") >= 0);
  assert.ok(html.indexOf("$132.53") >= 0);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
  assert.ok(html.indexOf("without collecting") >= 0);
  const paidWrites = a.writes.filter(function (w) { return w.body && (w.body.paymentStatus === "paid" || w.body.paymentStatus === "paid_other" || w.body.paidVia === "cash"); });
  assert.equal(paidWrites.length, 0, "End ride / trip_done never marks paid");
});

test("shared invoice trip 2 of 2 shows last-trip close-out with invoice total and Pay now", function () {
  const a = loadApp();
  const t1 = ride688({ status: "completed" });
  const t2 = ride688b({ status: "assigned" });
  a.st.scheduledRides = [t1, t2];
  const M = meterEnded({
    status: "running", code: "TRIP2END", schedId: t2.id, pay: { status: "none" },
    fare: { base: 1719, miles: 29, includedMiles: 1, afterMiles: 28, mileCents: 4004, waitMin: 0, waitCents: 0, sub: 5866, tax: 484, total: 6350, setFare: false },
    baseCents: 1852, perMileCents: 143, miles: 29
  });
  a.st.meter = M;
  a.end();
  assert.ok(a.st.meter);
  assert.equal(a.st.meter.status, "ended");
  assert.notEqual((a.st.meter.pay || {}).status, "trip_done");
  const html = a.screen();
  assert.ok(html.indexOf("Trip 2 of 2") >= 0, html);
  assert.ok(html.indexOf("$17.19") >= 0);
  assert.ok(html.indexOf("$63.50") >= 0);
  assert.ok(html.indexOf("$132.53") >= 0);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Unpaid") >= 0);
});

test("cash meter ride keeps the normal Ride ended screen with fare breakdown", function () {
  const a = loadApp();
  const html = a.html(cashMeter(), []);
  assert.ok(/Ride ended/.test(html));
  assert.ok(html.indexOf('id="meter-breakdown"') >= 0);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Mark paid another way") >= 0);
  assert.equal(html.indexOf("Invoice #"), -1);
  assert.equal(html.indexOf("Paid by invoice"), -1);
});

test("line items win over the meter; missing Square parts stay blank; extra passenger is its own line", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688(), ride688b()];
  const n = a.close.numbers(meterEnded());
  assert.equal(n.source, "square");
  assert.equal(n.baseCents, 1375);
  assert.equal(n.miles, 29);
  assert.equal(n.rateCents, 138);
  assert.equal(n.mileCents, 4002);
  assert.equal(n.taxCents, 443);
  assert.equal(n.legTotalCents, 5820);
  assert.equal(n.extras.length, 1);
  assert.equal(n.extras[0].totalCents, 1083);
  const bare = ride688({ sqInvoice: { number: "000688", status: "UNPAID", paid: false, totalCents: 13253, public_url: PAY, lineItems: [{ name: "Trip 1", note: "6:15 PM From 3021 Spring Branch Rd to 25010 Fort Augusta Dr" }] } });
  a.st.scheduledRides = [bare, ride688b()];
  const miss = a.close.numbers(meterEnded());
  assert.equal(miss.source, "square");
  assert.equal(miss.baseCents, null);
  assert.equal(miss.legTotalCents, null);
});

test("no line items: this trip uses the ride meter numbers; invoice total still from Square", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688({ sqInvoice: { number: "000688", status: "UNPAID", paid: false, totalCents: 13253, public_url: PAY } }), ride688b()];
  const n = a.close.numbers(meterEnded());
  assert.equal(n.source, "meter");
  assert.equal(n.legTotalCents, 6035);
  assert.equal(n.invoiceTotalCents, 13253);
});

test("prepaid End ride records Square paid and still leaves the close-out on screen", function () {
  const a = loadApp();
  const row = ride688({ prepaid: true, prepaidAmountCents: 12243, prepaidTaxCents: 1010, sqInvoice: { number: "000688", paid: true, status: "PAID", totalCents: 13253, subtotalCents: 12243, taxCents: 1010, tipCents: 500, paidTotalCents: 13753, lineItems: LINES_688 } });
  a.st.scheduledRides = [row];
  a.st.meter = meterEnded({ status: "running", prepaid: { invoiceNo: "000688", amountCents: 12243, taxCents: 1010, squarePaid: true }, pay: { status: "none" } });
  a.end();
  assert.ok(a.st.meter, "prepaid close-out stays until Done");
  assert.equal(a.st.meter.status, "paid");
  const html = a.screen();
  assert.ok(html.indexOf("Paid by invoice #000688") >= 0, html);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
  assert.equal(html.indexOf('id="meter-pay"'), -1);
});

test("version is v3.0d", function () {
  assert.equal((/^\s*var APP_VERSION = "([^"]+)"/m.exec(fs.readFileSync(path.join(__dirname, "../app/version.js"), "utf8")) || [])[1], "v3.0d");
});
