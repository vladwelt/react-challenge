# Booking Widget — Client & Server Documentation

Small appointment-booking widget built with Express (server) and React (client), TypeScript end-to-end.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Project Structure](#project-structure)
4. [Getting Started](#getting-started)
5. [Server](#server)
6. [Client](#client)
7. [Configuration](#configuration)
8. [Testing](#testing)
9. [Known Issues](#known-issues)

---

## Overview

The booking widget lets users browse available hourly appointment slots for the current day, pick a time, and submit a booking with their contact details. Data is stored in memory on the server (no database). The client is a single-page React app that talks to the server over a REST API.

| Layer    | Stack                          | Port  |
|----------|--------------------------------|-------|
| Server   | Express 4, TypeScript, tsx     | 3000  |
| Client   | React 18, Vite 5, TypeScript   | 5173  |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Browser (http://localhost:5173)                      │
│  ┌───────────────────────────────────────────────────┐  │
│  │  React App (client/App.tsx)                       │  │
│  │    └── api.ts  →  fetch("/api/...")               │  │
│  └───────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────┘
                           │  Vite dev proxy: /api → :3000
                           ▼
┌─────────────────────────────────────────────────────────┐
│  Express Server (server/index.ts)  :3000              │
│    GET  /api/slots                                      │
│    POST /api/bookings                                   │
│    GET  /api/bookings/:id                               │
│                                                         │
│  In-memory: slots[] + bookings[]                        │
└─────────────────────────────────────────────────────────┘
```

During development, the Vite dev server proxies all `/api/*` requests to the Express server on port 3000, so the client can use relative URLs like `/api/slots` without CORS configuration.

---

## Project Structure

```
react-challenge/
├── client/
│   ├── App.tsx          # Main React component (entry point + UI)
│   ├── api.ts           # HTTP helpers and slot formatting
│   ├── types.ts         # Shared TypeScript types (client-side)
│   └── index.html       # HTML shell, inline CSS, mounts React
├── server/
│   ├── index.ts         # Express app, routes, in-memory data
│   └── index.test.ts    # Smoke tests (requires running server)
├── vite.config.ts       # Vite config (root, proxy, React plugin)
├── tsconfig.json        # TypeScript config (server + client)
├── package.json         # Scripts and dependencies
├── setup.sh             # One-time setup script
└── README.md            # Quick start and known bugs
```

---

## Getting Started

### Prerequisites

- Node.js (with npm)
- Two terminal sessions for local development

### Install

```bash
npm install
```

Or run the setup script once (installs deps and type-checks):

```bash
./setup.sh
```

### Run (development)

Terminal 1 — start the API server:

```bash
npm run dev:server
```

Terminal 2 — start the React dev server:

```bash
npm run dev:client
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build (client only)

```bash
npm run build:client   # outputs to client/dist/
npm run preview        # preview production build
```

### npm Scripts

| Script           | Description                                      |
|------------------|--------------------------------------------------|
| `dev:server`     | Run Express with hot reload (`tsx watch`)        |
| `dev:client`     | Run Vite dev server on port 5173                 |
| `build:client`   | Production build of the React app                |
| `preview`        | Serve the production build locally               |
| `test`           | Run server smoke tests via `tsx --test`          |

---

## Server

**File:** `server/index.ts`

Express-based booking service with in-memory slot and booking storage. Slots are generated once at startup.

### Data Models

#### Slot

| Field              | Type     | Description                              |
|--------------------|----------|------------------------------------------|
| `id`               | `string` | Unique identifier (e.g. `"s1"`, `"s2"`)  |
| `startsAt`         | `string` | ISO 8601 datetime (UTC) when slot starts |
| `durationMinutes`  | `number` | Slot length in minutes (always 60)       |

#### Booking

| Field            | Type     | Description                    |
|------------------|----------|--------------------------------|
| `id`             | `string` | Unique identifier (e.g. `"b1"`)|
| `slotId`         | `string` | Reference to a Slot `id`         |
| `customerName`   | `string` | Customer display name          |
| `customerEmail`  | `string` | Customer email (required)      |
| `customerPhone`  | `string` | Customer phone number          |
| `createdAt`      | `string` | ISO 8601 datetime of creation  |

### Slot Generation

On startup, `generateSlots()` creates **24 hourly slots** for the current UTC day:

- Start time: today at `00:00:00.000 UTC`
- Each slot is 60 minutes apart
- IDs: `s1` through `s24`

### API Endpoints

#### `GET /api/slots`

Returns all slots for today that haven't passed, with availability status.

**Response `200`:**

```json
{
  "slots": [
    {
      "id": "s5",
      "startsAt": "2026-08-14T04:00:00.000Z",
      "durationMinutes": 60,
      "taken": false
    }
  ]
}
```

**Behavior:**

- Builds a set of already-booked slot IDs from the in-memory `bookings` array.
- Filters slots where `startsAt` is greater than today's date string (`YYYY-MM-DD`), using a string comparison on the ISO prefix.
- Adds a `taken: boolean` field to each slot.

---

#### `POST /api/bookings`

Creates a new booking for a slot.

**Request body (JSON):**

| Field            | Required | Description        |
|------------------|----------|--------------------|
| `slotId`         | Yes      | ID of slot to book |
| `customerEmail`  | Yes      | Customer email     |
| `customerName`   | No       | Defaults to `""`   |
| `customerPhone`  | No       | Defaults to `""`   |

**Responses:**

| Status | Condition                                      |
|--------|------------------------------------------------|
| `201`  | Booking created successfully                   |
| `400`  | Missing `slotId` or `customerEmail`            |
| `404`  | Slot not found                                 |
| `409`  | Slot already booked                            |

**Success response body:**

```json
{
  "id": "b1",
  "slotId": "s5",
  "customerName": "Jane Doe",
  "customerEmail": "jane@example.com",
  "customerPhone": "+1 555 0100",
  "createdAt": "2026-08-14T10:30:00.000Z"
}
```

**Behavior:**

- Validates required fields and slot existence.
- Checks for an existing booking with the same `slotId`.
- Simulates database write latency with a **200ms `setTimeout`** before persisting and responding.
- Logs incoming booking requests to the console: `[bookings] new booking request: ...`

---

#### `GET /api/bookings/:id`

Fetches a single booking by ID.

**Responses:**

| Status | Condition           |
|--------|---------------------|
| `200`  | Booking found       |
| `404`  | Booking not found   |

---

### Server Notes

- **No persistence:** All data is lost when the server restarts.
- **No authentication:** Any client can list slots and create bookings.
- **No CORS middleware:** Intended to be accessed via the Vite proxy in development, or served from the same origin in production.

---

## Client

**Entry point:** `client/App.tsx` (loaded from `client/index.html`)

Single-page React application with no routing. All UI, state, and rendering live in one component.

### Files

| File         | Role                                              |
|--------------|---------------------------------------------------|
| `App.tsx`    | Main component: slot list, booking form, messages |
| `api.ts`     | `fetch` wrappers and `formatSlot` helper          |
| `types.ts`   | TypeScript interfaces for `Slot` and `Booking`    |
| `index.html` | Page shell, inline CSS, `#root` mount point       |

### Types (`client/types.ts`)

#### Slot (client)

Same as server slot, plus:

| Field   | Type      | Description                          |
|---------|-----------|--------------------------------------|
| `taken` | `boolean` | Whether the slot is already booked   |

#### Booking

Identical shape to the server `Booking` type.

### API Layer (`client/api.ts`)

#### `fetchSlots(): Promise<Slot[]>`

- `GET /api/slots`
- Returns the `slots` array from the JSON response.

#### `createBooking(input): Promise<Booking>`

- `POST /api/bookings` with JSON body
- Throws an `Error` with the server's `error` message on non-OK responses.
- Returns the created booking on success.

#### `formatSlot(startsAtIso: string): string`

Formats a slot's ISO datetime for display in the user's local timezone via `Date.prototype.toLocaleString()`.

Parses the datetime by slicing the ISO string to the first 19 characters (dropping the `Z` suffix and milliseconds) before constructing a `Date`.

### UI Flow (`client/App.tsx`)

1. **Load slots** — On mount, `useEffect` calls `fetchSlots()` and stores results in state.
2. **Display slots** — Renders a list of slots showing formatted time, duration, and a "Choose" / "Booked" button.
3. **Select slot** — Clicking "Choose" on an available slot opens the booking form.
4. **Submit booking** — Form requires email; name and phone are optional.
   - Optimistically marks the selected slot as `taken` before the API call returns.
   - On success: shows confirmation message with booking ID and formatted time, clears form.
   - On failure: shows error message.
5. **Taken slots** — Disabled buttons with reduced opacity (CSS class `taken`).

### State

| State       | Type                              | Purpose                        |
|-------------|-----------------------------------|--------------------------------|
| `slots`     | `Slot[]`                          | Available slots from API       |
| `selected`  | `Slot \| null`                    | Currently chosen slot          |
| `name`      | `string`                          | Customer name input            |
| `email`     | `string`                          | Customer email input           |
| `phone`     | `string`                          | Customer phone input           |
| `message`   | `{ kind: "ok" \| "err"; text }`   | Success or error feedback      |

### Styling

Inline CSS in `index.html`:

- System font stack, max-width 640px centered layout
- Slot rows with flex layout, border, and rounded corners
- Taken slots at 50% opacity
- Green (`.ok`) and red (`.err`) message colors

---

## Configuration

### Vite (`vite.config.ts`)

```ts
{
  root: "client",           // Vite serves from client/
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",  // Forward API calls to Express
    },
  },
}
```

Uses `@vitejs/plugin-react` for JSX/TSX transformation and Fast Refresh.

### TypeScript (`tsconfig.json`)

- Target: ES2022
- Module: ESNext with Bundler resolution
- JSX: `react-jsx` (automatic runtime)
- Strict mode enabled
- Includes both `server/` and `client/` directories

### Dependencies

**Runtime:**

| Package     | Version | Used by  |
|-------------|---------|----------|
| `express`   | ^4.21   | Server   |
| `react`     | ^18.3   | Client   |
| `react-dom` | ^18.3   | Client   |

**Development:**

| Package                  | Purpose                        |
|--------------------------|--------------------------------|
| `tsx`                    | Run TypeScript server + tests  |
| `vite`                   | Client dev server and bundler  |
| `@vitejs/plugin-react`   | React support in Vite          |
| `typescript`             | Type checking                  |
| `@types/*`               | Type definitions               |

---

## Testing

**File:** `server/index.test.ts`

Smoke tests using Node's built-in test runner. **The server must be running** before tests execute.

```bash
# Terminal 1
npm run dev:server

# Terminal 2
npm test
# or: npx tsx server/index.test.ts
```

Set `BASE_URL` to override the default `http://localhost:3000`.

### Test Cases

| Test                                      | What it checks                          |
|-------------------------------------------|-----------------------------------------|
| `GET /api/slots returns a list`           | 200 response with a `slots` array       |
| `POST /api/bookings on a free slot`       | 201 response with valid booking object  |

These tests cover happy paths only and do not verify concurrency, timezone handling, or past-slot filtering correctness.

---

## Known Issues

Users have reported the following bugs (documented in `README.md`):

1. **Double booking** — The same time slot can occasionally be booked twice (two confirmation emails for the same slot). Likely related to the 200ms async delay in `POST /api/bookings` combined with a check-then-act race condition, and/or optimistic UI updates on the client without rollback.

2. **Past slots shown** — The slot list sometimes includes times that are clearly in the past. The server filters with `s.startsAt > today` (string comparison against `YYYY-MM-DD`), which compares full ISO strings to a date prefix rather than comparing actual timestamps.

3. **Wrong timezone in confirmation** — The booking confirmation shows an incorrect time for users in timezones different from the office. The client's `formatSlot` slices off the `Z` UTC suffix before parsing, causing the browser to interpret the datetime as local time instead of UTC.

There may be additional issues beyond these three.

---

## End-to-End Booking Flow

```
User opens app
      │
      ▼
GET /api/slots ──► Server filters today's slots, marks taken
      │
      ▼
User picks slot, fills form, submits
      │
      ▼
Client optimistically marks slot taken
      │
      ▼
POST /api/bookings ──► Server validates, waits 200ms, saves booking
      │
      ├── 201 ──► Show confirmation (booking ID + formatted time)
      └── 4xx ──► Show error message
```
