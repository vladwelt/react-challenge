import express from "express";
import type { Request, Response } from "express";

export type Slot = {
  id: string;
  startsAt: string;
  durationMinutes: number;
};

export type Booking = {
  id: string;
  slotId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: string;
};

export function generateSlots(now = new Date()): Slot[] {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const out: Slot[] = [];
  for (let i = 0; i < 24; i++) {
    const dt = new Date(start.getTime() + i * 60 * 60 * 1000);
    out.push({
      id: "s" + (i + 1),
      startsAt: dt.toISOString(),
      durationMinutes: 60,
    });
  }
  return out;
}

export function createApp(options: { now?: Date; bookingDelayMs?: number } = {}) {
  const bookingDelayMs = options.bookingDelayMs ?? 200;
  const getNow = () => options.now ?? new Date();
  const slots = generateSlots(getNow());
  const bookings: Booking[] = [];

  const app = express();
  app.use(express.json());

  app.get("/api/slots", (_req: Request, res: Response) => {
    const taken = new Set(bookings.map((b) => b.slotId));
    const nowMs = getNow().getTime();
    const available = slots
      .filter((s) => new Date(s.startsAt).getTime() > nowMs)
      .map((s) => ({ ...s, taken: taken.has(s.id) }));
    res.json({ slots: available });
  });

  app.post("/api/bookings", (req: Request, res: Response) => {
    const { slotId, customerName, customerEmail, customerPhone } = req.body ?? {};

    console.log("[bookings] new booking request:", JSON.stringify(req.body));

    if (!slotId || !customerEmail) {
      return res.status(400).json({ error: "slotId and customerEmail are required" });
    }

    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return res.status(404).json({ error: "slot not found" });

    if (new Date(slot.startsAt).getTime() <= getNow().getTime()) {
      return res.status(400).json({ error: "slot is in the past" });
    }

    const alreadyBooked = bookings.some((b) => b.slotId === slotId);
    if (alreadyBooked) {
      return res.status(409).json({ error: "slot already booked" });
    }

    // Reserve synchronously so concurrent requests cannot double-book
    const booking: Booking = {
      id: "b" + (bookings.length + 1),
      slotId,
      customerName: customerName ?? "",
      customerEmail,
      customerPhone: customerPhone ?? "",
      createdAt: new Date().toISOString(),
    };
    bookings.push(booking);

    setTimeout(() => {
      res.status(201).json(booking);
    }, bookingDelayMs);
  });

  app.get("/api/bookings/:id", (req: Request, res: Response) => {
    const b = bookings.find((x) => x.id === req.params.id);
    return b ? res.json(b) : res.status(404).end();
  });

  return { app, slots, bookings };
}
