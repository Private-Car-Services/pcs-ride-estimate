/* Rider blocklist (William Trammel and any future rides/BLOCKED entries).
   Local only: source checks plus mocked Worker calls. Drivers never load BLOCKED. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const rider = read("app/app.js");
const web = read("app.js");
const god = read("god/god.js");
const MSG = "We're unable to complete this booking. Please contact Private Car Services.";
const SEED = {
  william_trammel: {
    name: "William Trammel",
    phones: ["+17138230309", "7138230309"],
    emails: ["williamctrammel@gmail.com"],
    squareCustomerIds: ["QZ3FQEH5VGA2KYGV26MA882QTC"],
    active: true
  }
};

function extract(src, name) {
  const i = src.indexOf("function " + name + "(");
  assert.ok(i >= 0, name + " not found");
  let depth = 0, started = false;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") { depth++; started = true; }
    else if (src[j] === "}") { depth--; if (started && depth === 0) return src.slice(i, j + 1); }
  }
  throw new Error("unbalanced " + name);
}

function fakeFetch(status, body, calls) {
  return function (url, opts) {
    calls.push({ url: String(url), body: JSON.parse(opts.body) });
    return Promise.resolve({ status, ok: status < 400, json: () => Promise.resolve(body) });
  };
}

function walkFiles(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

test("rider app: riderBlockCheck posts to /rider/block-check and returns the 403 message when blocked", async () => {
  const calls = [];
  const ctx = {
    fetch: fakeFetch(403, { ok: false, blocked: true, error: MSG }, calls),
    METER_WORKER: "https://pcs-pay.pcsrides.workers.dev",
    AbortController, setTimeout, clearTimeout, JSON, String, Object
  };
  vm.createContext(ctx);
  vm.runInContext('var RIDER_BLOCK_MSG = "' + MSG + '";' + extract(rider, "riderBlockCheck"), ctx);
  assert.equal(await ctx.riderBlockCheck({ phone: "(713) 823-0309" }), MSG);
  assert.equal(calls[0].url, "https://pcs-pay.pcsrides.workers.dev/rider/block-check");
  assert.equal(calls[0].body.phone, "(713) 823-0309");
});

test("rider app: unblocked, network error, and a plain 403 all fail open", async () => {
  const ctx = {
    fetch: fakeFetch(200, { ok: true }, []),
    METER_WORKER: "x", AbortController, setTimeout, clearTimeout, JSON, String, Object
  };
  vm.createContext(ctx);
  vm.runInContext('var RIDER_BLOCK_MSG = "' + MSG + '";' + extract(rider, "riderBlockCheck"), ctx);
  assert.equal(await ctx.riderBlockCheck({ phone: "7135550100" }), "");
  ctx.fetch = function () { return Promise.reject(new Error("offline")); };
  assert.equal(await ctx.riderBlockCheck({ phone: "7138230309" }), "");
  ctx.fetch = fakeFetch(403, { ok: false, error: "Not allowed" }, []);
  assert.equal(await ctx.riderBlockCheck({}), "");
});

test("rider app: block check runs before publishRide; blocked booking and card-save messages are shown", () => {
  assert.ok(rider.includes('var RIDER_BLOCK_MSG = "' + MSG + '"'));
  assert.ok(rider.includes("function riderBlockCheck(probe)"));
  const chk = rider.indexOf("riderBlockCheck({\n              phone:");
  const pub = rider.indexOf("return publishRide(state.code, created);");
  assert.ok(chk > 0 && pub > chk, "check precedes publishRide");
  assert.ok(rider.includes("be.riderBlocked = true"));
  assert.ok(rider.includes("state.error = err && err.riderBlocked ? String(err.message || RIDER_BLOCK_MSG)"));
  assert.ok(rider.includes("err && err.data && err.data.blocked === true ? String(err.data.error || RIDER_BLOCK_MSG)"));
  assert.ok(rider.includes("squareCustomerId: (created && created.squareCustomerId) || \"\""));
});

test("web booking: webBlockCheck returns the 403 message when blocked, empty otherwise", async () => {
  const calls = [];
  const ctx = {
    fetchWithTimeout: (u, o) => fakeFetch(403, { ok: false, blocked: true, error: MSG }, calls)(u, o),
    JSON, String
  };
  vm.createContext(ctx);
  vm.runInContext('const WEB_BLOCK_MSG = "' + MSG + '";' + extract(web, "webBlockCheck"), ctx);
  assert.equal(await ctx.webBlockCheck({ phone: "713-823-0309", email: "x@example.com" }), MSG);
  assert.equal(calls[0].url, "https://pcs-pay.pcsrides.workers.dev/rider/block-check");
  ctx.fetchWithTimeout = (u, o) => fakeFetch(200, { ok: true }, [])(u, o);
  assert.equal(await ctx.webBlockCheck({}), "");
});

test("web booking: block check runs before submitBooking and shows the blocked message", () => {
  assert.ok(web.includes('const WEB_BLOCK_MSG = "' + MSG + '"'));
  assert.ok(web.includes("function webBlockCheck(probe)"));
  assert.ok(web.includes("function escBlock(s)"));
  const chk = web.indexOf("webBlockCheck({ phone: els.contactPhone.value.trim()");
  const sub = web.indexOf("return submitBooking(result, payChoice);");
  assert.ok(chk > 0 && sub > chk);
  assert.ok(web.includes("if (err && err.riderBlocked) {"));
  assert.ok(web.includes("showErr(escBlock(err.message || WEB_BLOCK_MSG))"));
  assert.ok(web.includes("confirmBtn.dataset.busy = ''"));
  assert.ok(web.includes("confirmBtn.textContent = 'Try again'"));
});

test("God mode: badges, confirms, loader, and William Trammel matching", () => {
  assert.ok(god.includes("function godBlockedLoad()"));
  assert.ok(god.includes('var body = { hub: "BLOCKED" }; if (t) body.godToken = t; else body.godPassword = pw;'));
  assert.ok(god.includes("PAY_WORKER + \"/god/read\""));
  assert.ok(god.includes("function godBlockMatch(blockMap, probe)"));
  assert.ok(god.includes("function godBlockProbe(r)"));
  assert.ok(god.includes("function godBlockedHit(r)"));
  assert.ok(god.includes("function godBlockedBadgeHtml(r)"));
  assert.ok(god.includes("BLOCKED RIDER"));
  assert.ok(god.includes("#c0161b"));
  assert.ok(god.includes("function godBlockedConfirm(r, what)"));
  assert.ok(god.includes("window.__pcsGodBlockCheck"));
  for (const needle of [
    'esc(r.rider) + godBlockedBadgeHtml(r)',
    'badge + godBlockedBadgeHtml(r)',
    'conflictBadgeHtml(r) + godBlockedBadgeHtml(r)',
    'esc(displayName(ride.name, "Rider")) + godBlockedBadgeHtml(ride)',
    '"</strong>" + godBlockedBadgeHtml(r)'
  ]) assert.ok(god.includes(needle), needle);
  assert.ok(god.includes('if (driverId && !godBlockedConfirm(row, "Assign a driver to this ride")) return Promise.reject(new Error("not assigned: blocked rider"))'));
  assert.ok(god.includes('if (!godBlockedConfirm({ riderPhone: f.phone, phone: f.phone, email: f.email, rider: f.name }, "Save this manual ride")) return;'));

  const helpers = [
    extract(god, "godBlockListOf"),
    extract(god, "godBlockPhone"),
    extract(god, "godBlockEmail"),
    extract(god, "godBlockMatch")
  ].join("\n");
  const ctx = { String, Object, Array };
  vm.createContext(ctx);
  vm.runInContext(helpers, ctx);
  for (const p of ["(713) 823-0309", "713-823-0309", "+17138230309", "17138230309", "7138230309"]) {
    assert.equal(ctx.godBlockMatch(SEED, { phone: p }).matchedBy, "phone", p);
  }
  assert.equal(ctx.godBlockMatch(SEED, { email: "Williamctrammel@gmail.com" }).matchedBy, "email");
  assert.equal(ctx.godBlockMatch(SEED, { squareCustomerId: "QZ3FQEH5VGA2KYGV26MA882QTC" }).matchedBy, "squareCustomerId");
  assert.equal(ctx.godBlockMatch(SEED, { phone: "7135550100", email: "other@example.com" }), null);
  assert.equal(ctx.godBlockMatch({ william_trammel: Object.assign({}, SEED.william_trammel, { active: false }) }, { phone: "7138230309" }), null);
});

test("driver app never references BLOCKED or /rider/block-check", () => {
  const files = walkFiles(path.join(root, "app/driver"), []);
  assert.ok(files.length > 0, "app/driver exists");
  for (const file of files) {
    if (!/\.(js|html|json|webmanifest)$/i.test(file)) continue;
    const src = fs.readFileSync(file, "utf8");
    assert.equal(src.includes("BLOCKED"), false, file + " must not mention BLOCKED");
    assert.equal(src.includes("/rider/block-check"), false, file + " must not call /rider/block-check");
  }
});
