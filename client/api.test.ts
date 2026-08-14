// Comprehensive client API scenario tests.
//
//   npm test
//   npx tsx --test client/api.test.ts
//
// formatSlot tests assert UTC-correct local display.
import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";
import { createBooking, fetchSlots, formatSlot } from "./api.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restoreAll();
});

describe("formatSlot", () => {
  test("formats a UTC ISO datetime for display", () => {
    const iso = "2026-08-14T18:00:00.000Z";
    const expected = new Date(iso).toLocaleString();
    assert.equal(formatSlot(iso), expected);
  });

  test("handles midnight UTC correctly", () => {
    const iso = "2026-08-14T00:00:00.000Z";
    const expected = new Date(iso).toLocaleString();
    assert.equal(formatSlot(iso), expected);
  });

  test("handles end-of-day UTC correctly", () => {
    const iso = "2026-08-14T23:00:00.000Z";
    const expected = new Date(iso).toLocaleString();
    assert.equal(formatSlot(iso), expected);
  });

  test("shows the same local time as the UTC instant (not office-local wall clock)", () => {
    // Users in non-UTC timezones should see their local equivalent of the UTC slot.
    const iso = "2026-08-14T18:00:00.000Z";
    const utcHours = new Date(iso).getHours();
    const displayed = new Date(iso).toLocaleString();
    const parsedDisplay = new Date(displayed);
    assert.equal(parsedDisplay.getHours(), utcHours);
    assert.equal(formatSlot(iso), displayed);
  });
});

describe("fetchSlots", () => {
  test("returns the slots array on success", async () => {
    const slots = [
      { id: "s1", startsAt: "2026-08-14T10:00:00.000Z", durationMinutes: 60, taken: false },
    ];
    globalThis.fetch = mock.fn(async () =>
      Response.json({ slots }),
    ) as typeof fetch;

    const result = await fetchSlots();
    assert.deepEqual(result, slots);
    assert.equal((globalThis.fetch as ReturnType<typeof mock.fn>).mock.calls.length, 1);
    assert.equal((globalThis.fetch as ReturnType<typeof mock.fn>).mock.calls[0]?.arguments[0], "/api/slots");
  });

  test("throws when response is not ok", async () => {
    globalThis.fetch = mock.fn(async () => new Response(null, { status: 503 })) as typeof fetch;

    await assert.rejects(
      () => fetchSlots(),
      /Failed to load slots \(503\)/,
    );
  });

  test("throws when slots array is missing", async () => {
    globalThis.fetch = mock.fn(async () => Response.json({})) as typeof fetch;

    await assert.rejects(
      () => fetchSlots(),
      /missing slots list/,
    );
  });

  test("throws when slots is not an array", async () => {
    globalThis.fetch = mock.fn(async () => Response.json({ slots: "nope" })) as typeof fetch;

    await assert.rejects(
      () => fetchSlots(),
      /missing slots list/,
    );
  });
});

describe("createBooking", () => {
  const input = {
    slotId: "s5",
    customerName: "Jane Doe",
    customerEmail: "jane@example.com",
    customerPhone: "+1 555 0100",
  };

  test("returns the created booking on success", async () => {
    const booking = {
      id: "b1",
      ...input,
      createdAt: "2026-08-14T10:30:00.000Z",
    };
    globalThis.fetch = mock.fn(async () => Response.json(booking, { status: 201 })) as typeof fetch;

    const result = await createBooking(input);
    assert.deepEqual(result, booking);

    const call = (globalThis.fetch as ReturnType<typeof mock.fn>).mock.calls[0];
    assert.equal(call?.arguments[0], "/api/bookings");
    assert.deepEqual(call?.arguments[1], {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  });

  test("throws the server error message on failure", async () => {
    globalThis.fetch = mock.fn(async () =>
      Response.json({ error: "slot already booked" }, { status: 409 }),
    ) as typeof fetch;

    await assert.rejects(
      () => createBooking(input),
      /slot already booked/,
    );
  });

  test("throws a generic message when error body is missing", async () => {
    globalThis.fetch = mock.fn(async () => new Response(null, { status: 500 })) as typeof fetch;

    await assert.rejects(
      () => createBooking(input),
      /booking failed/,
    );
  });

  test("throws a generic message when error body is not JSON", async () => {
    globalThis.fetch = mock.fn(async () =>
      new Response("upstream error", { status: 502, headers: { "Content-Type": "text/plain" } }),
    ) as typeof fetch;

    await assert.rejects(
      () => createBooking(input),
      /booking failed/,
    );
  });
});

describe("client UI scenarios (api layer expectations)", () => {
  test("booking flow uses slot id and email from form input", async () => {
    const booking = {
      id: "b1",
      slotId: "s7",
      customerName: "Test",
      customerEmail: "test@example.com",
      customerPhone: "",
      createdAt: "2026-08-14T12:00:00.000Z",
    };
    globalThis.fetch = mock.fn(async () => Response.json(booking, { status: 201 })) as typeof fetch;

    await createBooking({
      slotId: "s7",
      customerName: "Test",
      customerEmail: "test@example.com",
      customerPhone: "",
    });

    const body = JSON.parse(
      (globalThis.fetch as ReturnType<typeof mock.fn>).mock.calls[0]?.arguments[1]?.body as string,
    );
    assert.equal(body.slotId, "s7");
    assert.equal(body.customerEmail, "test@example.com");
  });

  test("confirmation message should use UTC-correct formatted slot time", () => {
    const startsAt = "2026-08-14T18:00:00.000Z";
    const confirmationTime = formatSlot(startsAt);
    assert.equal(confirmationTime, new Date(startsAt).toLocaleString());
  });
});
