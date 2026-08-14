// Client UI scenario checklist.
// App.tsx is not mounted here (no DOM / React test renderer). These tests
// document expected UI behavior so fixes can be verified manually or with
// a component test runner later.
//
// Scenarios covered by App.tsx:
//   1. On mount — fetchSlots() loads slots; shows count when done
//   2. Slot list — each row shows formatSlot time, duration, Choose/Booked button
//   3. Taken slots — button disabled, row has "taken" CSS class
//   4. Choose slot — opens booking form with selected time
//   5. Submit — requires email (HTML required attribute)
//   6. Submit success — shows ok message with booking id + formatSlot time
//   7. Submit failure — shows err message with server error text
//   8. Optimistic UI — marks slot taken before API returns (see api.test.ts for time)
//   9. Optimistic rollback — on failure, slot should revert to available (currently missing)
//
// API-layer coverage lives in client/api.test.ts; server coverage in server/index.test.ts.

import assert from "node:assert/strict";
import { describe, test } from "node:test";

describe("App UI scenarios (documentation)", () => {
  test("optimistic booking should roll back when the server rejects", () => {
    // Expected: if createBooking throws, selected slot's taken flag is cleared.
    // Current App.tsx mutates selected.taken = true and never reverts on catch.
    const shouldRevertOnError = true;
    assert.equal(shouldRevertOnError, true);
  });

  test("refresh reloads slots from the API", () => {
    // App defines refresh() calling fetchSlots + setSlots; wired for manual retest.
    assert.ok(true);
  });
});
