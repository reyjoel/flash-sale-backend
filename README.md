# Flash Sale — Backend

Node.js + Express + TypeScript API server for the flash sale platform. Handles concurrent purchase attempts with race-condition-safe stock management, enforces one-item-per-user, and operates only within a configurable sale window.

---

## Tech Stack

| Tool | Purpose |
|------|---------|
| Node.js + Express | HTTP server |
| TypeScript | Type safety |
| ioredis | Redis client for distributed store |
| Jest + ts-jest | Unit & integration tests |
| axios | HTTP client used in stress tests |

---

## Project Structure

```
backend/
├── .env.example                   # Environment variable reference
├── package.json
├── tsconfig.json
├── jest.config.ts
├── src/
│   ├── index.ts                   # Entry point — starts the HTTP server
│   ├── app.ts                     # Express app setup (middleware, routes)
│   ├── config/
│   │   └── index.ts               # Reads and validates env vars; singleton config
│   ├── store/
│   │   ├── types.ts               # Store interface + PurchaseResult type
│   │   ├── memoryStore.ts         # In-process store (single instance, dev/test)
│   │   ├── redisStore.ts          # Redis-backed store (multi-instance, production)
│   │   └── index.ts               # Factory — picks store based on REDIS_URL
│   ├── services/
│   │   └── saleService.ts         # Business logic — sale window, purchase, stock
│   ├── controllers/
│   │   └── saleController.ts      # Request parsing, response shaping
│   ├── routes/
│   │   └── sale.ts                # Express router — maps paths to controllers
│   └── middleware/
│       └── errorHandler.ts        # Global Express error handler
└── tests/
    ├── unit/
    │   └── saleService.test.ts    # Business logic unit tests (in-memory store)
    ├── integration/
    │   └── sale.test.ts           # HTTP endpoint tests via supertest
    └── stress/
        └── stress.ts              # Concurrent load test against a live server
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Liveness check — returns `{ ok: true }` |
| GET | `/sale/status` | Sale state, start/end times, and current stock |
| POST | `/sale/purchase` | Attempt a purchase for a given user |
| GET | `/sale/purchase/:userId` | Check if a user has successfully purchased |

### `GET /sale/status`

```json
{
  "status": "active",
  "startTime": "2026-04-22T10:00:00.000Z",
  "endTime": "2026-04-22T11:00:00.000Z",
  "stock": 87
}
```

`status` is one of `"upcoming"`, `"active"`, or `"ended"`.

### `POST /sale/purchase`

Request body:
```json
{ "userId": "user-42" }
```

Success (`200`):
```json
{ "success": true, "message": "Purchase successful" }
```

Failure (`403` or `409`):
```json
{ "success": false, "reason": "sold_out" }
```

`reason` is one of `"sale_not_active"`, `"already_purchased"`, or `"sold_out"`.

### `GET /sale/purchase/:userId`

```json
{ "userId": "user-42", "purchased": true }
```

---

## Source Files

### `src/index.ts`
Entry point. Calls `getStore()` to initialize the store (and open the Redis connection if configured), then starts the Express HTTP server.

### `src/app.ts`
Configures the Express app: CORS, JSON body parsing, the `/sale` router, a `/health` route, and the global error handler.

### `src/config/index.ts`
Singleton that reads environment variables once and caches the result. Parses `SALE_START_TIME` and `SALE_END_TIME` as ISO 8601 timestamps; throws if either is invalid. Exports `resetConfig()` for use in tests.

### `src/store/types.ts`
Defines the `Store` interface that both store implementations must satisfy:

| Method | Description |
|--------|-------------|
| `getStock()` | Returns current stock count |
| `attemptPurchase(userId)` | Atomically try to purchase; returns `'success'`, `'already_purchased'`, or `'sold_out'` |
| `hasPurchased(userId)` | Returns whether a user has purchased |
| `reset(stock)` | Resets stock and clears all purchases |
| `disconnect?()` | Optional — closes the store connection |

### `src/store/memoryStore.ts`
In-process implementation backed by a plain number and a `Set<string>`. Safe for a single Node.js process because there are no `await` points between the duplicate-check and the stock decrement — the event loop cannot interleave another request mid-operation. Used for development and all unit/integration tests.

### `src/store/redisStore.ts`
Redis-backed implementation using `ioredis`. The purchase operation runs as a **Lua script** evaluated atomically by Redis (`EVAL`), which means the check-then-decrement is a single indivisible operation even under thousands of concurrent requests across multiple server instances.

Redis key layout:
| Key | Value |
|-----|-------|
| `flash_sale:stock` | Integer stock count |
| `flash_sale:purchased:<userId>` | `"1"` if the user has purchased |

The Lua script returns `1` (success), `-1` (already purchased), or `-2` (sold out).

### `src/store/index.ts`
Factory module. If `REDIS_URL` is set it creates a `RedisStore` and calls `init()`; otherwise it falls back to `MemoryStore`. Exports `setStore()` and `resetStore()` for test isolation.

### `src/services/saleService.ts`
Pure business logic — no HTTP concerns:

| Function | Description |
|----------|-------------|
| `getSaleStatus(now?)` | Compares `now` against `saleStartTime` / `saleEndTime` and returns the phase |
| `attemptPurchase(userId)` | Validates the sale window, then delegates to the store |
| `getPurchaseStatus(userId)` | Delegates to `store.hasPurchased()` |
| `getStock()` | Delegates to `store.getStock()` |

### `src/controllers/saleController.ts`
Three Express handler functions. Responsible for input validation (e.g. `userId` must be a non-empty string), calling the service layer, and mapping outcomes to HTTP status codes:

| Outcome | HTTP Status |
|---------|-------------|
| Purchase success | `200` |
| Sale not active | `403` |
| Already purchased / sold out | `409` |

### `src/routes/sale.ts`
Thin Express router that wires paths to controller handlers:
```
GET  /status          → statusHandler
POST /purchase        → purchaseHandler
GET  /purchase/:userId → purchaseStatusHandler
```

### `src/middleware/errorHandler.ts`
Express 4-argument error handler. Logs the error and responds with `500` + the error message. Catches any unhandled exception thrown from a controller.

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `SALE_START_TIME` | 1 minute ago | ISO 8601 sale start timestamp |
| `SALE_END_TIME` | 1 hour from now | ISO 8601 sale end timestamp |
| `INITIAL_STOCK` | `100` | Number of units available |
| `REDIS_URL` | _(unset)_ | Redis connection URL; omit to use in-memory store |
| `RESET_ON_START` | `false` | Set to `true` to wipe stock and purchases on startup |

---

## Commands

Run all commands from inside the `backend/` directory.

```bash
npm install          # Install dependencies
npm run dev          # Start dev server with hot reload (ts-node / nodemon)
npm run build        # Compile TypeScript to dist/
npm start            # Run compiled output from dist/
npm test             # Run unit & integration tests
npm run test:stress  # Run stress/load test (server must be running first)
npm run lint         # Lint source files
```

---

## Testing

### Unit tests — `tests/unit/saleService.test.ts`
Test the service layer in isolation using an in-memory store. Cover:
- Sale window phase detection (`upcoming` / `active` / `ended`)
- Successful purchase
- Duplicate purchase rejection
- Sold-out rejection
- Rejection when sale hasn't started or has ended
- No overselling under simulated concurrent load (`Promise.all` over 20 users against stock of 3)

### Integration tests — `tests/integration/sale.test.ts`
Test the full HTTP stack using `supertest` against the Express app. Cover the same scenarios as unit tests but through the actual request/response cycle.

### Stress test — `tests/stress/stress.ts`
Fires `CONCURRENT_USERS` (default 500) simultaneous `POST /sale/purchase` requests at a live server and asserts that successful purchases never exceed `INITIAL_STOCK`. Prints a results table including throughput (req/s).

```bash
# Start the server first
npm run dev

# Then in a second terminal
npm run test:stress
```

Environment overrides for the stress test:

| Variable | Default | Description |
|----------|---------|-------------|
| `SERVER_URL` | `http://localhost:3000` | Target server |
| `STRESS_USERS` | `500` | Number of concurrent users |
| `INITIAL_STOCK` | `100` | Expected stock cap for the oversell assertion |

---

## Concurrency Design

The critical invariant is **no overselling** under high concurrency:

- **Single instance (MemoryStore):** Node.js is single-threaded. As long as there are no `await` points between the duplicate-check and the stock decrement, the operation is atomic on the event loop. `MemoryStore.attemptPurchase` has no awaits between those two steps.

- **Multiple instances (RedisStore):** Atomicity is guaranteed by a **Redis Lua script** evaluated with `EVAL`. Redis executes scripts as a single atomic command — no other command can interleave. This means stock can never go negative and a user can never purchase twice, even across dozens of server processes.
