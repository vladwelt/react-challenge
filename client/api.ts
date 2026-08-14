import type { Slot, Booking } from "./types";

export async function fetchSlots(): Promise<Slot[]> {
  const r = await fetch("/api/slots");
  if (!r.ok) {
    throw new Error(`Failed to load slots (${r.status}). Is the API server running on port 3000?`);
  }
  const data = (await r.json()) as { slots?: Slot[] };
  if (!Array.isArray(data.slots)) {
    throw new Error("Unexpected API response — missing slots list");
  }
  return data.slots;
}

export async function createBooking(input: {
  slotId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}): Promise<Booking> {
  const r = await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error ?? "booking failed");
  }
  return r.json();
}

export function formatSlot(startsAtIso: string): string {
  return new Date(startsAtIso).toLocaleString();
}
