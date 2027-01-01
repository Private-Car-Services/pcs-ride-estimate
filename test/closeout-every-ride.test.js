/* v3.0e: original close-out after every End ride. Invoiced rides show every Square line,
   the full invoice total, paid/unpaid, and one This leg line. Real #000688 / #000689 lines. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const SRC = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const PAY688 = "https://app.squareup.com/pay-invoice/invtmp:2a800252-5ba3-4c7a-923b-9a5e164075ff";
const PAY689 = "https://app.squareup.com/pay-invoice/invtmp:3f24c301-f95a-4278-b1f9-e649ecfbf500";

const LINES_688 = [
  { grossCents: 1375, name: "$13.75 one way service nights m/f 6p-10p weekends & holidays 6a-10p", note: "Pick up: 6:15 pm", qty: "1", taxCents: 113, totalCents: 1488, unitCents: 1375 },
  { grossCents: 4002, name: "$1.38 per mile nights, weekends & holidays", note: "From: 3021 Spring Branch dr\nMontgomery \nTo: 25010 Fort Augusta dr\nSpring", qty: "29", taxCents: 330, totalCents: 4332, unitCents: 138 },
  { grossCents: 1719, name: "$17.19 one way service late nights 10p-6a ", note: "Pick up 11:00 pm", qty: "1", taxCents: 142, totalCents: 1861, unitCents: 1719 },
  { grossCents: 4147, name: "$1.43 per mile late night M-F and Holidays", note: "From: 25010 Fort Augusta dr\nSpring \nTo: 3021 Spring Branch dr\nMontgomery", qty: "29", taxCents: 342, totalCents: 4489, unitCents: 143 },
  { grossCents: 1000, name: "$5 Additional per passenger after first two passengers ", note: "", qty: "2", taxCents: 83, totalCents: 1083, unitCents: 500 }
];
const LINES_689 = [
  { grossCents: 1375, name: "$13.75 one way service nights m/f 6p-10p weekends & holidays 6a-10p", note: "Thursday 12-31-26 8:30 pm", qty: "1", taxCents: 113, totalCents: 1488, unitCents: 1375 },
  { grossCents: 828, name: "$1.38 per mile one way weekends & holidays", note: "From: 17728 Mill Manor dr\nMontgomery\nTo: Margaritaville Conroe", qty: "6", taxCents: 0, totalCents: 828, unitCents: 138 },
  { grossCents: 1719, name: "$17.19 one way service late nights 10p-6a ", note: "Friday 1-1-27 12:15 am", qty: "1", taxCents: 142, totalCents: 1861, unitCents: 1719 },
  { grossCents: 858, name: "$1.43 per mile late night M-F and Holidays", note: "From: Margaritaville Conroe\nTo: 17728 Mill Manor dr\nMontgomery", qty: "6", taxCents: 71, totalCents: 929, unitCents: 143 }
];

function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} },
    appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return ""; },
    removeAttribute: function () {}, remove: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
}
function loadApp() {
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2022, carSeats: 6, carMake: "Chevrolet", carModel: "Suburban", carPlate: "ABC1234", carColor: "Black", name: "Matthew Wragge" })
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
  return { st: st, writes: writes, html: sandbox.__pcsEndedPaid.html, close: sandbox.__pcsCloseout, end: sandbox.__pcsSchedMeter.end, screen: sandbox.__pcsSchedMeter.screen };
}

function sq688(leg, extra) {
  return Object.assign({
    number: "000688", paid: false, status: "UNPAID", public_url: PAY688, totalCents: 13253, extrasCents: 1083,
    lines: LINES_688, leg: leg
  }, extra || {});
}
function ride688t1(extra) {
  return Object.assign({
    id: "D1F7C27C-C1C9-4206-8A57-5A3ED1D37643", title: "PCS Pick up Amanda Lynn for event", rider: "Pick up Amanda Lynn for event",
    pickup: "3021 Spring Branch Rd, Montgomery, TX", dropoff: "25010 Fort Augusta Dr, Spring, TX",
    start: "2026-12-31T18:15:00-06:00", status: "assigned", assignedDriverId: "mwragge_privatetaxiservices_net",
    prepaid: false, prepaidInvoiceNo: "000688",
    sqInvoice: sq688({ lineIdx: [0, 1], n: 1, of: 2, source: "square_lines", subtotalCents: 5377, taxCents: 443, totalCents: 5820 })
  }, extra || {});
}
function ride688t2(extra) {
  return Object.assign({
    id: "BBA4A7D0-83B8-4373-8000-59CBCDC17F86", title: "PCS Pick up Amanda Lynn from event", rider: "Pick up Amanda Lynn from event",
    pickup: "25010 Fort Augusta Dr, Spring, TX", dropoff: "3021 Spring Branch Rd, Montgomery, TX",
    start: "2026-12-31T23:00:00-06:00", status: "assigned", assignedDriverId: "mwragge_privatetaxiservices_net",
    prepaid: false, prepaidInvoiceNo: "000688",
    sqInvoice: sq688({ lineIdx: [2, 3], n: 2, of: 2, source: "square_lines", subtotalCents: 5866, taxCents: 484, totalCents: 6350 })
  }, extra || {});
}
function ride689t1(extra) {
  return Object.assign({
    id: "B97C249C-9BC3-49E4-8797-77A7ED88FD8E", pickup: "17728 Mill Manor Dr, Montgomery, TX 77316",
    dropoff: "Margaritaville Lake Resort Lake Conroe, 600 Margaritaville Pkwy, Montgomery, TX 77356",
    start: "2026-12-31T20:30:00-06:00", status: "assigned", assignedDriverId: "mwragge_privatetaxiservices_net",
    prepaidInvoiceNo: "000689",
    sqInvoice: { number: "000689", paid: false, status: "UNPAID", public_url: PAY689, totalCents: 5106, extrasCents: 0, subtotalCents: 4780, taxCents: 326, lines: LINES_689,
      leg: { lineIdx: [0, 1], n: 1, of: 2, source: "square_lines", subtotalCents: 2203, taxCents: 113, totalCents: 2316 } }
  }, extra || {});
}
function ride689t2(extra) {
  return Object.assign(ride689t1({
    id: "F2766A44-925F-4072-A624-537A9C0D4265",
    pickup: "Margaritaville Lake Resort Lake Conroe, 600 Margaritaville Pkwy, Montgomery, TX 77356",
    dropoff: "17728 Mill Manor Dr, Montgomery, TX 77316",
    start: "2027-01-01T00:15:00-06:00",
    sqInvoice: { number: "000689", paid: false, status: "UNPAID", public_url: PAY689, totalCents: 5106, extrasCents: 0, subtotalCents: 4780, taxCents: 326, lines: LINES_689,
      leg: { lineIdx: [2, 3], n: 2, of: 2, source: "square_lines", subtotalCents: 2577, taxCents: 213, totalCents: 2790 } }
  }), extra || {});
}
function meterEnded(extra) {
  const now = Date.now();
  return Object.assign({
    v: 1, code: "KSEUUGZB", status: "ended", startedAt: now - 46 * 60000, endedAt: now, minutes: 46,
    metered: false, schedId: "D1F7C27C-C1C9-4206-8A57-5A3ED1D37643",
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
    metered: true, meterKind: "cash", tier: "day", tierLabel: "Day Trip", perMileCents: 110, baseCents: 1210, includedMiles: 1,
    waitCentsPerMin: 40, minCents: 1210, stepCents: 25, taxRate: 0.0825, miles: 8, waitMin: 0,
    fare: { base: 1210, miles: 8, includedMiles: 1, afterMiles: 7, mileCents: 770, waitMin: 0, waitCents: 0, sub: 1980, tax: 163, total: 1980, cashDiscCents: 163, cashFareShownCents: 1980, setFare: false },
    pay: { status: "unpaid" }, driverId: "mwragge_privatetaxiservices_net"
  }, extra || {});
}

function assertInvoiceCloseout(html, invoiceNo, total, leg, paidWord) {
  assert.ok(html.indexOf('id="meter-breakdown"') >= 0, html);
  assert.equal(html.indexOf('id="meter-closeout-numbers"'), -1, "v3.0d card must be gone");
  assert.equal(html.indexOf(">Meter<"), -1, "no Meter line on invoiced rides");
  assert.equal(html.indexOf("meter-inv-line-"), -1, "Square line list must stay off the close-out");
  assert.ok(html.indexOf("Invoice #" + invoiceNo) >= 0, html);
  assert.ok(html.indexOf(total) >= 0, "missing invoice total " + total + " in " + html);
  if (leg) assert.ok(html.indexOf("This leg: " + leg) >= 0, "missing This leg " + leg + " in " + html);
  else assert.equal(html.indexOf("This leg:"), -1, html);
  assert.equal(html.indexOf("This leg: \u2014"), -1);
  assert.ok(html.indexOf(paidWord) >= 0, html);
}
function invoiceTotalsBlock(html) {
  const start = html.indexOf('id="meter-inv-totals"');
  assert.ok(start >= 0, "invoice card is missing Total plus tax / Tip / Grand total: " + html);
  return html.slice(start, start + 1400);
}
function assertInvoiceTotals(html, total, tip, grand) {
  const block = invoiceTotalsBlock(html);
  assert.ok(block.indexOf("Total plus tax") >= 0 && block.indexOf(total) >= 0, block);
  assert.ok(block.indexOf(">Tip<") >= 0 && block.indexOf(tip) >= 0, block);
  assert.ok(block.indexOf("Grand total") >= 0 && block.indexOf(grand) >= 0, block);
}

test("#000688 trip 1 shows invoice total $132.53, This leg $58.20, Unpaid, and no Square line list", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688t1(), ride688t2()];
  const n = a.close.invoice(meterEnded());
  assert.equal(n.invoiceNo.replace(/^#/, ""), "000688");
  assert.equal(n.totalCents, 13253);
  assert.equal(n.legTotalCents, 5820);
  assert.equal(n.paid, false);
  const html = a.html(meterEnded({ pay: { status: "trip_done", tripN: 1, tripOf: 2 } }), a.st.scheduledRides);
  assert.ok(/Ride ended/.test(html), html);
  assertInvoiceCloseout(html, "000688", "$132.53", "$58.20", "Unpaid");
  assert.equal(html.indexOf("$10.83"), -1);
  assert.ok(html.indexOf("Total plus tax") >= 0 && html.indexOf("Tip") >= 0 && html.indexOf("Grand total") >= 0, html);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Mark paid another way") >= 0);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
});

test("#000688 trip 2 shows its own leg $63.50 and invoice total $132.53", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688t1({ status: "completed" }), ride688t2()];
  const M = meterEnded({ schedId: "BBA4A7D0-83B8-4373-8000-59CBCDC17F86", code: "TRIP2END" });
  const n = a.close.invoice(M);
  assert.equal(n.totalCents, 13253);
  assert.equal(n.legTotalCents, 6350);
  const html = a.html(M, a.st.scheduledRides);
  assert.ok(/Ride ended/.test(html), html);
  assertInvoiceCloseout(html, "000688", "$132.53", "$63.50", "Unpaid");
  assert.equal(html.indexOf("This leg: $58.20"), -1);
  assert.ok(html.indexOf("Total plus tax") >= 0 && html.indexOf("Grand total") >= 0, html);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Mark paid another way") >= 0);
});

test("#000689 trip 1 and trip 2 show their own legs and invoice total $51.06", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride689t1(), ride689t2()];
  const t1 = a.close.invoice(meterEnded({ schedId: "B97C249C-9BC3-49E4-8797-77A7ED88FD8E" }));
  assert.equal(t1.totalCents, 5106);
  assert.equal(t1.legTotalCents, 2316);
  const html1 = a.html(meterEnded({ schedId: "B97C249C-9BC3-49E4-8797-77A7ED88FD8E", pay: { status: "trip_done", tripN: 1, tripOf: 2 } }), a.st.scheduledRides);
  assertInvoiceCloseout(html1, "000689", "$51.06", "$23.16", "Unpaid");
  const t2 = a.close.invoice(meterEnded({ schedId: "F2766A44-925F-4072-A624-537A9C0D4265" }));
  assert.equal(t2.legTotalCents, 2790);
  const html2 = a.html(meterEnded({ schedId: "F2766A44-925F-4072-A624-537A9C0D4265" }), [ride689t1({ status: "completed" }), ride689t2()]);
  assertInvoiceCloseout(html2, "000689", "$51.06", "$27.90", "Unpaid");
});

test("trip 2 with no leg of its own hides This leg and does not borrow trip 1 $58.20", function () {
  const a = loadApp();
  const t2 = ride688t2({ sqInvoice: { number: "000688", paid: false, status: "UNPAID", public_url: PAY688, totalCents: 13253, lines: LINES_688 } });
  a.st.scheduledRides = [ride688t1({ status: "completed" }), t2];
  const M = meterEnded({ schedId: "BBA4A7D0-83B8-4373-8000-59CBCDC17F86", code: "TRIP2NOLEG" });
  const n = a.close.invoice(M);
  assert.equal(n.legTotalCents, null);
  const html = a.html(M, a.st.scheduledRides);
  assertInvoiceCloseout(html, "000688", "$132.53", "", "Unpaid");
  assert.equal(html.indexOf("$58.20"), -1);
  assert.equal(html.indexOf("$63.50"), -1);
});

test("a card whose leg n belongs to the other trip hides This leg", function () {
  const a = loadApp();
  const t2 = ride688t2({ sqInvoice: sq688({ lineIdx: [0, 1], n: 1, of: 2, source: "square_lines", subtotalCents: 5377, taxCents: 443, totalCents: 5820 }) });
  a.st.scheduledRides = [ride688t1({ status: "completed" }), t2];
  const n = a.close.invoice(meterEnded({ schedId: "BBA4A7D0-83B8-4373-8000-59CBCDC17F86" }));
  assert.equal(n.legTotalCents, null);
});

test("legacy leg without lines still shows invoice total and This leg; no Meter line", function () {
  const a = loadApp();
  const row = ride688t1({ sqInvoice: { number: "000688", status: "UNPAID", paid: false, totalCents: 13253, public_url: PAY688, leg: { n: 1, of: 2, subtotalCents: 5377, taxCents: 443 } } });
  a.st.scheduledRides = [row, ride688t2({ sqInvoice: { number: "000688", status: "UNPAID", paid: false, totalCents: 13253, leg: { n: 2, of: 2, subtotalCents: 5866, taxCents: 484 } } })];
  const n = a.close.invoice(meterEnded());
  assert.equal(n.totalCents, 13253);
  assert.equal(n.legTotalCents, 5820);
  const html = a.html(meterEnded(), a.st.scheduledRides);
  assert.ok(html.indexOf("$132.53") >= 0 && html.indexOf("This leg: $58.20") >= 0, html);
  assert.equal(html.indexOf(">Meter<"), -1);
  assert.equal(html.indexOf("$60.35"), -1, "meter total must not stand in for the invoice");
});

test("shared invoice trip 1 of 2 stays on the original close-out; Done does not mark paid", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688t1(), ride688t2()];
  a.st.meter = meterEnded({ status: "running", pay: { status: "none" } });
  a.end();
  assert.ok(a.st.meter);
  assert.equal(a.st.meter.pay.status, "trip_done");
  const html = a.screen();
  assert.ok(/Ride ended/.test(html), html);
  assert.ok(html.indexOf("$132.53") >= 0 && html.indexOf("This leg: $58.20") >= 0, html);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
  assert.equal(a.writes.filter(function (w) { return w.body && (w.body.paymentStatus === "paid" || w.body.paidVia === "cash"); }).length, 0);
});

test("paid invoice close-out shows Paid, invoice total, and Done; no Pay now", function () {
  const a = loadApp();
  const rides = [{
    id: "icloud_758225ba423ebec75a3f", prepaid: true, prepaidInvoiceNo: "000682", prepaidAmountCents: 7670, prepaidTaxCents: 633,
    assignedDriverId: "mwragge_privatetaxiservices_net", status: "completed",
    sqInvoice: { number: "000682", paid: true, status: "PAID", subtotalCents: 7670, taxCents: 633, totalCents: 8303, tipCents: 1534, paidTotalCents: 9837, receipt_url: "https://squareup.com/receipt/preview/45fyvJJ2l5prPbF4NnNeGb4ieGJZY" }
  }];
  const html = a.html(meterEnded({
    schedId: "icloud_758225ba423ebec75a3f", status: "paid",
    prepaid: { invoiceNo: "000682", amountCents: 7670, taxCents: 633, squarePaid: true },
    pay: { status: "paid_other", method: "square_invoice", prepaid: true, invoiceNo: "000682", squareInvoicePaid: true, amountCents: 8303, tipCents: 1534, paidTotalCents: 9837 }
  }), rides);
  assert.ok(html.indexOf("Paid") >= 0, html);
  assert.ok(html.indexOf("$83.03") >= 0, html);
  assert.equal(html.indexOf("This leg:"), -1, "single ride #000682 has no leg");
  assert.equal(html.indexOf('id="meter-pay"'), -1);
  assert.ok(html.indexOf('id="meter-done"') >= 0);
  assertInvoiceCloseout(html, "000682", "$83.03", "", "Paid");
  assertInvoiceTotals(html, "$83.03", "$15.34", "$98.37");
});

test("Square already showing the invoice paid keeps Total plus tax / Tip / Grand total on the close-out", function () {
  const a = loadApp();
  const rides = [{
    id: "icloud_758225ba423ebec75a3f", prepaid: true, prepaidInvoiceNo: "000682", prepaidAmountCents: 7670, prepaidTaxCents: 633,
    assignedDriverId: "mwragge_privatetaxiservices_net", status: "completed",
    sqInvoice: { number: "000682", paid: true, status: "PAID", subtotalCents: 7670, taxCents: 633, totalCents: 8303, tipCents: 1534, paidTotalCents: 9837 }
  }];
  const M = meterEnded({ schedId: "icloud_758225ba423ebec75a3f", payChk: "fin", prepaid: { invoiceNo: "000682", amountCents: 7670, taxCents: 633, squarePaid: true } });
  a.st.scheduledRides = rides;
  const n = a.close.invoice(M);
  assert.equal(n.paid, true);
  assert.equal(n.tipCents, 1534);
  assert.equal(n.grandCents, 9837);
  const html = a.html(M, rides);
  assert.ok(html.indexOf("Paid") >= 0, html);
  assertInvoiceCloseout(html, "000682", "$83.03", "", "Paid");
  assertInvoiceTotals(html, "$83.03", "$15.34", "$98.37");
  assert.equal(html.indexOf('id="meter-pay"'), -1);
});

test("cash marked on the board keeps Total plus tax / Tip / Grand total on the paid invoiced close-out", function () {
  const a = loadApp();
  const row = ride688t1({ paidCash: { by: "driver", driverId: "mwragge_privatetaxiservices_net", method: "cash", cents: 13253 } });
  a.st.scheduledRides = [row, ride688t2()];
  const n = a.close.invoice(meterEnded());
  assert.equal(n.paid, true);
  assert.equal(n.cash, true);
  const html = a.html(meterEnded(), a.st.scheduledRides);
  assert.ok(html.indexOf("Paid cash") >= 0 || html.indexOf("Paid") >= 0, html);
  assertInvoiceCloseout(html, "000688", "$132.53", "$58.20", "Paid cash");
  assertInvoiceTotals(html, "$132.53", "\u2014", "\u2014");
  assert.equal(html.indexOf("meter-inv-line-"), -1);
});

test("ride marked paid cash in the app keeps Total plus tax / Tip / Grand total", function () {
  const a = loadApp();
  a.st.scheduledRides = [ride688t1(), ride688t2()];
  const M = meterEnded({ status: "paid", pay: { status: "paid_other", method: "cash", amountCents: 13253 } });
  const n = a.close.invoice(M);
  assert.equal(n.paid, true);
  assert.equal(n.cash, true);
  const html = a.html(M, a.st.scheduledRides);
  assert.ok(html.indexOf("Paid cash") >= 0 || html.indexOf("cash") >= 0, html);
  assertInvoiceCloseout(html, "000688", "$132.53", "$58.20", "Paid cash");
  assertInvoiceTotals(html, "$132.53", "\u2014", "\u2014");
  assert.ok(html.indexOf('id="meter-done"') >= 0);
});

test("cash recorded in the app counts as settled", function () {
  const a = loadApp();
  const row = ride688t1({ paidCash: { by: "driver", driverId: "mwragge_privatetaxiservices_net", method: "cash", cents: 13253 } });
  a.st.scheduledRides = [row, ride688t2()];
  const n = a.close.invoice(meterEnded());
  assert.equal(n.paid, true);
  const html = a.html(meterEnded(), a.st.scheduledRides);
  assert.ok(html.indexOf("Paid cash") >= 0 || html.indexOf("Paid") >= 0, html);
  assertInvoiceTotals(html, "$132.53", "\u2014", "\u2014");
});

test("cash meter ride keeps the original Ride ended screen with fare breakdown", function () {
  const a = loadApp();
  const html = a.html(cashMeter(), []);
  assert.ok(/Ride ended/.test(html));
  assert.ok(html.indexOf('id="meter-breakdown"') >= 0);
  assert.ok(html.indexOf('id="meter-start-row"') >= 0);
  assert.ok(html.indexOf('id="meter-pay"') >= 0);
  assert.ok(html.indexOf("Mark paid another way") >= 0);
  assert.equal(html.indexOf("This leg:"), -1);
  assert.equal(html.indexOf('id="meter-closeout-numbers"'), -1);
});

test("version is v3.0e", function () {
  assert.equal((/^\s*var APP_VERSION = "([^"]+)"/m.exec(fs.readFileSync(path.join(__dirname, "../app/version.js"), "utf8")) || [])[1], "v3.0e");
});
