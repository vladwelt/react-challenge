# Change log

Record of work done on the booking widget. Add new entries at the top under the current date.

---

## 2026-08-14

### Client loading state stuck on "Loading slots…"

**Problem:** `loading` was initialized to `true` but never set to `false` after `fetchSlots()` resolved. The loading message stayed visible forever.

**Fix:** Use `.finally(() => setLoading(false))` in the mount `useEffect`; set `loadError` in `.catch()`.

**Files:** `client/App.tsx`

---

### Timezone tests (README issue #3)

**Added:** `formatSlot` tests in `client/api.test.ts` assert UTC ISO strings are converted to the user's local time via `new Date(iso).toLocaleString()` (regression guard for the old Z-stripping bug).

**Files:** `client/api.test.ts`

**Tests:** `client/api.test.ts` → `formatSlot` describe block, `"confirmation message should use UTC-correct formatted slot time"`

---

### Bug fixes (README known issues)

All three reported user issues were fixed. Full test suite passes (`npm test` — 35 tests).

#### 1. Double-booking the same slot

**Problem:** Two concurrent `POST /api/bookings` requests for the same slot could both succeed. The server checked availability, then waited 200ms (`setTimeout`) before writing — a classic check-then-act race.

**Fix:** Reserve the booking synchronously (`bookings.push(...)`) before the simulated DB delay. The second concurrent request now sees the slot as taken and gets `409`.

**Files:** `server/app.ts`

**Test:** `server/index.test.ts` → `"only one concurrent booking succeeds for the same slot"`

---

#### 2. Past time slots shown in the list

**Problem:** `GET /api/slots` filtered with `s.startsAt > today` where `today` was a date string (`YYYY-MM-DD`). String comparison against full ISO timestamps did not reliably exclude slots that had already started.

**Fix:** Compare timestamps: `new Date(s.startsAt).getTime() > getNow().getTime()`.

**Files:** `server/app.ts`

**Test:** `server/index.test.ts` → `"does not include slots whose start time is already in the past"`

**Also added:** `POST /api/bookings` now returns `400` when booking a slot whose start time is in the past.

**Test:** `server/index.test.ts` → `"rejects booking a slot whose start time is already in the past"`

---

#### 3. Wrong time in booking confirmation (timezone)

**Problem:** `formatSlot` stripped the `Z` UTC suffix (`startsAtIso.slice(0, 19)`) before parsing, so the browser treated the time as local wall clock instead of UTC.

**Fix:** Parse the full ISO string: `new Date(startsAtIso).toLocaleString()`.

**Files:** `client/api.ts`

**Tests:** `client/api.test.ts` → `formatSlot` describe block

---

#### 4. Optimistic UI did not roll back on failure (client)

**Problem:** `App.tsx` mutated `selected.taken = true` before the API call and never reverted on error.

**Fix:** Immutable state updates via `setSlots`; revert `taken: false` in the `catch` block.

**Files:** `client/App.tsx`

**Documented in:** `client/App.test.ts` → `"optimistic booking should roll back when the server rejects"`

---

### Test suite added

Comprehensive scenario tests for client and server. Tests run in-process — no need to start `dev:server` first.

| File | Purpose |
|------|---------|
| `server/app.ts` | Extracted app factory with injectable `now` and `bookingDelayMs` for deterministic tests |
| `server/index.ts` | Thin entry point — creates app and listens on port 3000 |
| `server/test-helpers.ts` | Ephemeral port binding and HTTP helpers for tests |
| `server/index.test.ts` | Server API scenarios (slots, bookings, validation, concurrency, E2E) |
| `client/api.test.ts` | `formatSlot`, `fetchSlots`, `createBooking` with mocked `fetch` |
| `client/App.test.ts` | UI scenario checklist (App not mounted — no DOM test runner) |

**Script change:** `package.json` → `"test"` runs all three test files.

**Before:** `server/index.test.ts` had 2 smoke tests that required a running server.

**After:** 35 tests, self-contained, covering happy paths and regression guards for the known bugs.

---

### Server refactor (for testability)

| Before | After |
|--------|-------|
| All logic in `server/index.ts` with module-level state | Logic in `server/app.ts` via `createApp()` |
| Server had to be running for tests | Each test gets a fresh in-memory app instance |
| Fixed `now` at module load | `getNow()` returns injectable `options.now` or live `new Date()` |

---

### How to verify

```bash
npm test
```

Expected: 35 pass, 0 fail.

---

## Template for future entries

```markdown
## YYYY-MM-DD

### Short title

**Problem:** …

**Fix:** …

**Files:** …

**Test:** …
```
