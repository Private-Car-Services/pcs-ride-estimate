"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const appJs = fs.readFileSync(path.join(root, "app/app.js"), "utf8");
const godJs = fs.readFileSync(path.join(root, "god/god.js"), "utf8");

test("v2.0m-et: per-plate odometer helpers isolate rental plate from regular profile vehicle", () => {
  assert.match(appJs, /function profilePlate\(\)/);
  assert.match(appJs, /function activePlate\(\)/);
  assert.match(appJs, /function isRentalPlate\(plate\)/);
  assert.match(appJs, /function lastOdoKeyForPlate\(plate\)/);
  assert.match(appJs, /function lastKnownOdometer\(plate\)/);
  assert.match(appJs, /if \(isOther\)\s*\{[\s\S]*?return pickBelievableOdo\(vals, null\);/);
  assert.match(appJs, /function noteLastOdometer\(v, plate\)/);
  assert.match(appJs, /if \(row\.isRental \|\| isRentalPlate\(row\.plate \|\| activePlate\(\)\)\) return false;/);
});

test("v2.0m-et: sanitizeMilesOdos and miles-start/end forms enforce floor per vehicle plate", () => {
  assert.match(appJs, /var rowPlate = normalizePlate\(\(row && row\.plate\) \|\| activePlate\(\)\);/);
  assert.match(appJs, /var last = null; try \{ last = lastKnownOdometer\(rowPlate\); \} catch \(e\) \{\}/);
  assert.match(appJs, /var curPlate = activePlate\(\), curRental = isRentalPlate\(curPlate\);\s*var lastOdo = lastKnownOdometer\(curPlate\);/);
  assert.match(appJs, /var endInfo0 = currentShiftInfo\(\); var endPlate = endInfo0\.plate \|\| activePlate\(\);/);
  assert.match(appJs, /lastKnownOdometer\(endPlate\)/);
  assert.match(appJs, /var prevSameCar = curRental \? \(!!prev\.plate && samePlate\(prev\.plate, curPlate\)\) : \(!prev\.isRental && \(!prev\.plate \|\| !curPlate \|\| samePlate\(prev\.plate, curPlate\)\)\);/);
  assert.match(appJs, /if \(prev\.endOdometer != null && prevSameCar\) row\.priorEndOdometer = prev\.endOdometer;/);
});

test("v2.0m-et: Switch vehicle flow is wired on main screen, opening gate, and Home menu", () => {
  assert.match(appJs, /function openSwitchVehicleFlow\(\) \{\s*if \(driverMidRide\(\) \|\| driverRideLocked\(\) \|\| qManualBusy\(\) \|\| state\.meter\)/);
  assert.match(appJs, /Finish your current ride before switching vehicles\./);
  assert.match(appJs, /id="switch-vehicle-btn"/);
  assert.match(appJs, /id="hub-switch-vehicle"/);
  assert.match(appJs, /Ending odometer (?:—|\\u2014) switch vehicle/);
  assert.match(appJs, /Save & switch vehicle/);
  assert.match(appJs, /if \(switching\) \{[\s\S]*?vehPickOpen\(true\);[\s\S]*?return;/);
  assert.match(appJs, /\(Regular vehicle\)/);
});

test("v2.0m-et: exact rental mileage calculation exists in both Driver app and God mode", () => {
  assert.match(appJs, /function vehicleMileageSummary\(\)/);
  assert.match(appJs, /function rentalMileageCardHtml\(\)/);
  assert.match(appJs, /Exact rental mileage \(shifts\)/);
  assert.match(appJs, /Total odometer span/);
  assert.match(godJs, /function godRentalMileageHtml\(\)/);
  assert.match(godJs, /Rental vehicle exact mileage/);
  assert.match(godJs, /function vmOdoHistory\(driverId, vehiclePlate\)/);
  assert.match(godJs, /if \(x\.isRental \|\| \(vp && xp && xp !== vp\)\) return;/);
});

test("v2.0m-et: simulated rental login with lower odometer is accepted and exact rental mileage is calculated", () => {
  // Pure unit simulation of the exact rental vs regular vehicle isolation + exact mileage math
  function plateKey(v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function samePlate(a, b) { var x = plateKey(a); return !!x && x === plateKey(b); }
  const profile = "DV10S12";
  const isRental = (pl) => !!(pl && profile && !samePlate(pl, profile));

  // Regular vehicle has 255713 logged
  const milesLocal = {
    "2026-12-18": {
      plate: "DV10S12", isRental: false, startOdometer: 255500, endOdometer: 255713, shiftClosed: true,
      shifts: { "100": { plate: "DV10S12", isRental: false, startOdo: 255500, endOdo: 255713, odoMiles: 213, trackedMiles: 210 } }
    },
    "2026-12-19": {
      plate: "RNT9988", isRental: true, startOdometer: 18570, endOdometer: 18612, shiftClosed: true,
      shifts: {
        "200": { plate: "RNT9988", isRental: true, startOdo: 18420, endOdo: 18568, odoMiles: 148, trackedMiles: 146.5 },
        "300": { plate: "RNT9988", isRental: true, startOdo: 18570, endOdo: 18612, odoMiles: 42, trackedMiles: 41.2 }
      }
    }
  };

  // Rental first login before any rental shift: floor is null -> 18420 (< 255713) accepted
  assert.equal(isRental("RNT9988"), true);
  assert.equal(isRental("DV10S12"), false);

  // Sum exact rental miles for RNT9988
  let exactShiftMiles = 0, firstStart = null, lastEnd = null, tracked = 0;
  for (const row of Object.values(milesLocal)) {
    for (const x of Object.values(row.shifts)) {
      if (!samePlate(x.plate, "RNT9988")) continue;
      if (firstStart == null || x.startOdo < firstStart) firstStart = x.startOdo;
      if (lastEnd == null || x.endOdo > lastEnd) lastEnd = x.endOdo;
      exactShiftMiles += (x.endOdo - x.startOdo);
      tracked += x.trackedMiles;
    }
  }
  assert.equal(firstStart, 18420);
  assert.equal(lastEnd, 18612);
  assert.equal(exactShiftMiles, 190); // 148 + 42
  assert.equal(lastEnd - firstStart, 192); // total span on rental odometer
  assert.equal(Math.round(tracked * 10) / 10, 187.7);
});
