// Comprehensive server scenario tests.
// Runs in-process — no need to start dev:server separately.
//
//   npm test
//   npx tsx --test server/index.test.ts
//
// Some tests document regression guards for past-slot filtering and
// concurrent double-booking. Fix the implementation if any of them fail.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createApp } from "./app.js";
import { close, listen, postJson } from "./test-helpers.js";

const FIXED_NOW = new Date("2026-08-14T15:30:00.000Z");

describe("GET /api/slots", () => {
  test("returns 200 with a slots array", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await fetch(`${baseUrl}/api/slots`);
      assert.equal(r.status, 200);
      const body = (await r.json()) as { slots: unknown[] };
      assert.ok(Array.isArray(body.slots));
    } finally {
      await close(server);
    }
  });

  test("each slot has id, startsAt, durationMinutes, and taken", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
        slots: { id: string; startsAt: string; durationMinutes: number; taken: boolean }[];
      };
      assert.ok(slots.length > 0);
      for (const slot of slots) {
        assert.match(slot.id, /^s\d+$/);
        assert.ok(slot.startsAt.endsWith("Z"));
        assert.equal(slot.durationMinutes, 60);
        assert.equal(typeof slot.taken, "boolean");
      }
    } finally {
      await close(server);
    }
  });

  test("generates up to 24 hourly slots for the UTC day", async () => {
    const { app, slots: allSlots } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    assert.equal(allSlots.length, 24);
    assert.equal(allSlots[0]?.startsAt, "2026-08-14T00:00:00.000Z");
    assert.equal(allSlots[23]?.startsAt, "2026-08-14T23:00:00.000Z");

    const { server, baseUrl } = await listen(app);
    try {
      const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
        slots: { startsAt: string }[];
      };
      assert.ok(slots.length <= 24);
    } finally {
      await close(server);
    }
  });

  test("marks booked slots as taken", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const slotId = "s20";
      const book = await postJson(baseUrl, "/api/bookings", {
        slotId,
        customerEmail: "taken@example.com",
      });
      assert.equal(book.status, 201);

      const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
        slots: { id: string; taken: boolean }[];
      };
      const booked = slots.find((s) => s.id === slotId);
      assert.ok(booked, "booked slot should still appear in the list");
      assert.equal(booked.taken, true);
    } finally {
      await close(server);
    }
  });

  test("does not include slots whose start time is already in the past", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
        slots: { id: string; startsAt: string }[];
      };
      const pastSlotIds = new Set(
        Array.from({ length: 15 }, (_, i) => `s${i + 1}`), // s1–s15 end before 15:30 UTC
      );
      for (const slot of slots) {
        assert.ok(!pastSlotIds.has(slot.id), `past slot ${slot.id} (${slot.startsAt}) should be filtered out`);
      }
    } finally {
      await close(server);
    }
  });

  test("includes future slots for the rest of today", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
        slots: { id: string }[];
      };
      const ids = new Set(slots.map((s) => s.id));
      assert.ok(ids.has("s17"), "16:00 UTC slot should be available");
      assert.ok(ids.has("s24"), "23:00 UTC slot should be available");
    } finally {
      await close(server);
    }
  });
});

describe("POST /api/bookings", () => {
  test("creates a booking on a free slot (201)", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s18",
        customerName: "Jane Doe",
        customerEmail: "jane@example.com",
        customerPhone: "+1 555 0100",
      });
      assert.equal(r.status, 201);
      const booking = (await r.json()) as {
        id: string;
        slotId: string;
        customerName: string;
        customerEmail: string;
        customerPhone: string;
        createdAt: string;
      };
      assert.match(booking.id, /^b\d+$/);
      assert.equal(booking.slotId, "s18");
      assert.equal(booking.customerName, "Jane Doe");
      assert.equal(booking.customerEmail, "jane@example.com");
      assert.equal(booking.customerPhone, "+1 555 0100");
      assert.ok(booking.createdAt);
    } finally {
      await close(server);
    }
  });

  test("defaults optional name and phone to empty strings", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s19",
        customerEmail: "minimal@example.com",
      });
      assert.equal(r.status, 201);
      const booking = (await r.json()) as { customerName: string; customerPhone: string };
      assert.equal(booking.customerName, "");
      assert.equal(booking.customerPhone, "");
    } finally {
      await close(server);
    }
  });

  test("returns 400 when slotId is missing", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        customerEmail: "missing-slot@example.com",
      });
      assert.equal(r.status, 400);
      const body = (await r.json()) as { error: string };
      assert.match(body.error, /slotId/i);
    } finally {
      await close(server);
    }
  });

  test("returns 400 when customerEmail is missing", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s18",
        customerName: "No Email",
      });
      assert.equal(r.status, 400);
      const body = (await r.json()) as { error: string };
      assert.match(body.error, /customerEmail/i);
    } finally {
      await close(server);
    }
  });

  test("returns 400 when body is empty", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {});
      assert.equal(r.status, 400);
    } finally {
      await close(server);
    }
  });

  test("returns 404 for unknown slotId", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s999",
        customerEmail: "ghost@example.com",
      });
      assert.equal(r.status, 404);
      const body = (await r.json()) as { error: string };
      assert.match(body.error, /not found/i);
    } finally {
      await close(server);
    }
  });

  test("returns 409 when slot is already booked", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const payload = { slotId: "s20", customerEmail: "first@example.com" };
      assert.equal((await postJson(baseUrl, "/api/bookings", payload)).status, 201);

      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s20",
        customerEmail: "second@example.com",
      });
      assert.equal(r.status, 409);
      const body = (await r.json()) as { error: string };
      assert.match(body.error, /already booked/i);
    } finally {
      await close(server);
    }
  });

  test("assigns sequential booking ids", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const first = (await postJson(baseUrl, "/api/bookings", {
        slotId: "s21",
        customerEmail: "one@example.com",
      })).json() as Promise<{ id: string }>;
      const second = (await postJson(baseUrl, "/api/bookings", {
        slotId: "s22",
        customerEmail: "two@example.com",
      })).json() as Promise<{ id: string }>;
      assert.equal((await first).id, "b1");
      assert.equal((await second).id, "b2");
    } finally {
      await close(server);
    }
  });

  test("rejects booking a slot whose start time is already in the past", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await postJson(baseUrl, "/api/bookings", {
        slotId: "s1", // 00:00 UTC, well before FIXED_NOW (15:30 UTC)
        customerEmail: "past@example.com",
      });
      assert.equal(r.status, 400, "past slots should be rejected, not accepted");
    } finally {
      await close(server);
    }
  });

  test("only one concurrent booking succeeds for the same slot", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 50 });
    const { server, baseUrl } = await listen(app);
    try {
      const payload = { slotId: "s23", customerEmail: "race@example.com" };
      const results = await Promise.all([
        postJson(baseUrl, "/api/bookings", payload),
        postJson(baseUrl, "/api/bookings", payload),
      ]);
      const statuses = results.map((r) => r.status).sort();
      assert.deepEqual(statuses, [201, 409], "concurrent requests must not double-book");
    } finally {
      await close(server);
    }
  });
});

describe("GET /api/bookings/:id", () => {
  test("returns 200 with the booking when it exists", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const created = (await (
        await postJson(baseUrl, "/api/bookings", {
          slotId: "s18",
          customerEmail: "lookup@example.com",
          customerName: "Lookup User",
        })
      ).json()) as { id: string; slotId: string; customerEmail: string };

      const r = await fetch(`${baseUrl}/api/bookings/${created.id}`);
      assert.equal(r.status, 200);
      const booking = (await r.json()) as typeof created & { customerName: string };
      assert.equal(booking.id, created.id);
      assert.equal(booking.slotId, "s18");
      assert.equal(booking.customerEmail, "lookup@example.com");
      assert.equal(booking.customerName, "Lookup User");
    } finally {
      await close(server);
    }
  });

  test("returns 404 for unknown booking id", async () => {
    const { app } = createApp({ now: FIXED_NOW, bookingDelayMs: 0 });
    const { server, baseUrl } = await listen(app);
    try {
      const r = await fetch(`${baseUrl}/api/bookings/b999`);
      assert.equal(r.status, 404);
    } finally {
      await close(server);
    }
  });
});

describe("end-to-end booking flow", () => {
  let server: Awaited<ReturnType<typeof listen>>["server"];
  let baseUrl: string;

  before(async () => {
    ({ server, baseUrl } = await listen(createApp({ now: FIXED_NOW, bookingDelayMs: 0 }).app));
  });

  after(async () => {
    await close(server);
  });

  test("list → book → fetch confirmation", async () => {
    const { slots } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
      slots: { id: string; taken: boolean }[];
    };
    const free = slots.find((s) => !s.taken);
    assert.ok(free, "expected a free slot");

    const created = (await (
      await postJson(baseUrl, "/api/bookings", {
        slotId: free.id,
        customerName: "E2E User",
        customerEmail: "e2e@example.com",
      })
    ).json()) as { id: string };

    const fetched = await fetch(`${baseUrl}/api/bookings/${created.id}`);
    assert.equal(fetched.status, 200);

    const { slots: after } = (await (await fetch(`${baseUrl}/api/slots`)).json()) as {
      slots: { id: string; taken: boolean }[];
    };
    assert.equal(after.find((s) => s.id === free.id)?.taken, true);
  });
});
