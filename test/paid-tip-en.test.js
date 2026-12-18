/* v2.0m-en (Matthew 12/17, #000682 / A6PXMFM9): Paid: Square verified close-out screen shows Total plus tax, Tip, and Grand total
   even when the board card's sqInvoice still holds the stale UNPAID snapshot. Pure money-math & split-invoice guards. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

function loadApp() {
  const noop = function () {};
  const el = function () {
    return { style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: function () { return false; } },
      appendChild: noop, setAttribute: noop, removeAttribute: noop, addEventListener: noop, removeEventListener: noop,
      querySelector: function () { return null; }, querySelectorAll: function () { return []; }, innerHTML: "", textContent: "" };
  };
  const store = {};
  const sandbox = {
    console: console, Date: Date, Math: Math, JSON: JSON, Number: Number, String: String, Object: Object, Array: Array,
    Promise: Promise, RegExp: RegExp, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isFinite: isFinite, isNaN: isNaN,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, Symbol: Symbol, URL: URL,
    setTimeout: function () { return 0; }, clearTimeout: noop, setInterval: function () { return 0; }, clearInterval: noop,
    document: {
      currentScript: null, readyState: "complete", title: "",
      createElement: el, getElementById: function () { return null; }, querySelector: function () { return null; },
      querySelectorAll: function () { return []; }, addEventListener: noop,
      head: { appendChild: noop }, body: { appendChild: noop, getAttribute: function (k) { return k === "data-app" ? "driver" : null; }, setAttribute: noop, classList: { add: noop, remove: noop } }, documentElement: { appendChild: noop }
    },
    location: { search: "", hash: "", hostname: "private-car-services.github.io", protocol: "https:", origin: "https://private-car-services.github.io", href: "https://private-car-services.github.io/pcs-ride-estimate/app/driver/" },
    navigator: { userAgent: "Mozilla/5.0", geolocation: null },
    localStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    sessionStorage: { getItem: function () { return null; }, setItem: noop, removeItem: noop },
    fetch: function () { return Promise.reject(new Error("no network in test")); },
    Audio: function () { return { play: function () { return Promise.resolve(); } }; },
    PCS_APP_VERSION: "v2.0m-en",
    PCS_DRIVER_MODE: true, addEventListener: noop, removeEventListener: noop, matchMedia: function () { return { matches: false, addEventListener: noop }; }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(__dirname, "..", "app", "app.js"), "utf8");
  vm.runInNewContext(code, sandbox, { filename: "app/app.js" });
  return sandbox;
}

const W = loadApp();
const PP = W.__pcsPrepaid;

const stale682Ride = {
  id: "icloud_758225ba423ebec75a3f",
  prepaid: false,
  prepaidInvoiceNo: "000682",
  sqInvoice: {
    number: "000682",
    status: "UNPAID",
    paid: false,
    subtotalCents: 7670,
    taxCents: 633,
    totalCents: 8303,
    tipCents: 0,
    paidTotalCents: 0
  }
};

test("v2.0m-en #000682: live Square tip ($15.34) and grand total ($98.37) override stale UNPAID ride.sqInvoice", () => {
  const P = {
    status: "paid_other",
    method: "square_invoice",
    squareInvoicePaid: true,
    invoiceNo: "000682",
    amountCents: 8303,
    tipCents: 1534,
    paidTotalCents: 9837
  };
  const pp = PP.paidPrepaid(P, stale682Ride);
  const t = PP.totals(pp);
  assert.deepEqual(t, { total: 8303, tip: 1534, grand: 9837 });
  const html = PP.badgeHtml(pp, "meter-paid-prepaid", true);
  assert.ok(html.includes("Paid: Square verified, invoice #000682"));
  assert.ok(html.includes("Total plus tax") && html.includes("$83.03"));
  assert.ok(html.includes("Tip") && html.includes("$15.34"));
  assert.ok(html.includes("Grand total") && html.includes("$98.37"));
});

test("v2.0m-en $0.00 tip paid invoice with stale UNPAID snapshot shows Total $83.03, Tip $0.00, Grand total $83.03", () => {
  const P = {
    status: "paid_other",
    method: "square_invoice",
    squareInvoicePaid: true,
    invoiceNo: "000682",
    amountCents: 8303,
    tipCents: 0,
    paidTotalCents: 8303
  };
  const pp = PP.paidPrepaid(P, stale682Ride);
  assert.deepEqual(PP.totals(pp), { total: 8303, tip: 0, grand: 8303 });
});

test("v2.0m-en split / multi-ride invoice hides Tip and Grand total and never double-counts tip", () => {
  const splitRideShared = Object.assign({}, stale682Ride, {
    prepaidAmountCents: 3835,
    prepaidTaxCents: 316,
    sqInvoice: Object.assign({}, stale682Ride.sqInvoice, { shared: true })
  });
  const P = { squareInvoicePaid: true, invoiceNo: "000682", amountCents: 4151, tipCents: 1534, paidTotalCents: 9837 };
  assert.deepEqual(PP.totals(PP.paidPrepaid(P, splitRideShared)), { total: 4151, tip: null, grand: null });

  const splitRideLeg = Object.assign({}, stale682Ride, {
    sqInvoice: Object.assign({}, stale682Ride.sqInvoice, { leg: 1 })
  });
  assert.deepEqual(PP.totals(PP.paidPrepaid(P, splitRideLeg)), { total: null, tip: null, grand: null });
});

test("v2.0m-en mismatched paidTotalCents guard hides Tip and Grand total rather than guessing", () => {
  const P = {
    squareInvoicePaid: true,
    invoiceNo: "000682",
    amountCents: 8303,
    tipCents: 1534,
    paidTotalCents: 9999 /* disagrees with 8303 + 1534 = 9837 */
  };
  assert.deepEqual(PP.totals(PP.paidPrepaid(P, stale682Ride)), { total: 8303, tip: null, grand: null });
});

test("v2.0m-en already-PAID ride.sqInvoice works when P has null tipCents/paidTotalCents", () => {
  const paidRide = Object.assign({}, stale682Ride, {
    sqInvoice: Object.assign({}, stale682Ride.sqInvoice, { status: "PAID", paid: true, tipCents: 1534, paidTotalCents: 9837 })
  });
  const P = { squareInvoicePaid: true, invoiceNo: "000682", amountCents: 8303, tipCents: null, paidTotalCents: null };
  assert.deepEqual(PP.totals(PP.paidPrepaid(P, paidRide)), { total: 8303, tip: 1534, grand: 9837 });
});

test("v2.0m-en driver commission stays strictly on pre-tax subtotal ($76.70 -> 30% = $23.01), never tax or tip", () => {
  const wk = PP.week({ amountCents: 7670, taxCents: 633, squarePaid: true }, null, 30);
  assert.equal(wk.fareSub, 7670);
  assert.equal(wk.fareTax, 633);
  assert.equal(wk.fareTotal, 8303);
  assert.equal(wk.commissionCents, 2301);
});
