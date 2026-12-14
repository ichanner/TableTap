# TableTap

Scan the code on the table, order from a phone, and follow the ticket from the kitchen to the table.

## Stack

| Layer | Choice |
| --- | --- |
| Front end | Next.js 14 (App Router) + React |
| API | Express |
| Realtime | Socket.io |
| Database | MongoDB |
| Cache + queue | Redis |
| Image processing | ImageMagick |
| Local environment | Docker Compose |

## Layout

```
server/        Express API, Socket.io, MongoDB + Redis access, seed script
web/           Next.js app (diner menu, kitchen board, floor view, dashboard)
```

## Who owns what

| Area | Owner |
| --- | --- |
| Server foundation, data layer (Mongo + Redis), REST routes, auth, seed | Haoxuan |
| Socket.io rooms + kitchen board screen | Ian |
| Diner menu, cart and order tracker | Adrian |
| Floor view, manager dashboard, Docker, README | Peter |

Interfaces are fixed so we can work in parallel: the API paths and socket events
below are the contract. If something needs to change, change it here first.

## API sketch

```
POST   /api/auth/login            staff sign in
GET    /api/diner/menu?token=     menu for a table code
POST   /api/diner/orders          place an order
GET    /api/kitchen/orders        open tickets
PATCH  /api/orders/:id/items/:itemId   move one item along
GET    /api/floor                 tables + open orders
GET    /api/analytics?days=14     manager report
```

## Socket rooms

```
restaurant:<id>   every staff screen
session:<id>      one diner's order tracker
```

Events pushed from the server: `order:new`, `order:updated`, `table:closed`,
`service:request`, `service:ack`, `menu:soldout`, `menu:updated`.

## Running it

### Option 1: Docker Compose (Recommended)

Starts MongoDB, Redis, runs the one-shot seed script, and launches the Express API (with ImageMagick preinstalled):

```bash
docker compose up --build
```

> Note: The `web` service in `docker-compose.yml` is currently commented out until `web/package.json` and `web/Dockerfile` are added. Once available, uncomment the `web` service to start the full stack on `http://localhost:3000`.

### Option 2: Manual Local Setup

Make sure local **MongoDB** (`127.0.0.1:27017`), **Redis** (`127.0.0.1:6379`), and **ImageMagick** are installed and running.

```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

The API listens on `http://localhost:4000` (health check: `GET /api/health`).

### Seeding & Demo Accounts

Running `npm run seed` resets the database to a clean demo state (1 sample restaurant, 4 categories, 8 menu items, 6 tables with signed QR tokens, 3 staff accounts, and 35 historical orders over the last 14 days) and warms the Redis menu cache. If the database is already seeded, `npm run seed` exits without overwriting; pass `SEED_FORCE=1 npm run seed` to wipe and reseed. It also prints a sample diner QR URL for Table `T1` in the console.

| Role | Email | Password |
| --- | --- | --- |
| Manager | `manager@tabletap.dev` | `password123` |
| Kitchen | `kitchen@tabletap.dev` | `password123` |
| Server | `server@tabletap.dev` | `password123` |

### Environment Variables

| Service | Variable | Default / Example | Purpose |
| --- | --- | --- | --- |
| `server` | `PORT` | `4000` | Express & Socket.io listen port |
| `server` | `MONGO_URI` | `mongodb://127.0.0.1:27017` | MongoDB connection string |
| `server` | `DB_NAME` | `tabletap` | MongoDB database name |
| `server` | `REDIS_URL` | `redis://127.0.0.1:6379` | Redis connection string |
| `server` | `SESSION_SECRET` | `change-me` | Express session signing secret |
| `server` | `TABLE_TOKEN_SECRET` | `change-me` | HMAC secret for table QR tokens |
| `server` | `WEB_ORIGIN` | `http://localhost:3000` | Allowed CORS origin |
| `server` | `PUBLIC_WEB_URL` | `http://localhost:3000` | Base URL embedded in QR codes |
| `web` | `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Browser API base URL |
| `web` | `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000` | Browser Socket.io server URL |
| `web` | `INTERNAL_API_URL` | `http://server:4000` | Container-to-container SSR API URL |

## Working on it

- One branch per area, e.g. `feat/server-core`, `feat/diner-web`.
- Small commits, one thing at a time.
- Pull `main` before you push; open a PR if you touched someone else's area.
