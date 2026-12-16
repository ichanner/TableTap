# TableTap

CS554 Final Project

TableTap is a restaurant ordering and management application. Customers scan a QR code at their table, browse the menu, place orders and track their food in real time. Kitchen staff, servers and managers have separate views for handling orders and managing the restaurant.

## Features

### Diners

- Access the menu through a table's QR code without creating an account
- Filter menu items by category and dietary preferences
- Customize items, add notes and manage cart quantities
- Place orders and track individual items in real time
- Call a server or request the bill

### Kitchen

- View incoming orders in arrival order
- See quantities, modifiers, notes and ticket age
- Update individual items from received to preparing to ready
- Mark menu items as sold out or available again

### Floor staff

- View tables and their open orders
- Receive alerts when food is ready
- Acknowledge service requests
- Mark orders as served and close tables

### Managers

- Create, edit and delete menu items and categories
- Upload menu photos
- Create tables and download their QR codes
- Manage staff accounts and roles
- View order history, revenue, popular items and busiest hours

## Technologies

| Technology | Usage |
| --- | --- |
| Next.js 16 | App Router, server-side rendering and frontend routing |
| React | Interactive menus, forms, carts and staff dashboards |
| Node.js and Express | REST API, authentication and application logic |
| MongoDB | Restaurants, users, tables, menu items, orders and sessions |
| Redis | Menu and analytics caching, kitchen queue and table status |
| Socket.io | Live order updates, availability changes and service requests |
| ImageMagick | Resizing, cropping and converting uploaded menu photos to WebP |
| Docker Compose | Running the frontend, backend, database and Redis together |

## Project structure

```text
server/
  src/
    config/
    data/
    middleware/
    realtime/
    routes/
    utils/
    app.js
  seed.js
  Dockerfile

web/
  app/
  components/
  hooks/
  lib/
  Dockerfile

docker-compose.yml
```

## Running with Docker

Docker Compose is the recommended way to run the project. It handles the required services and dependencies, including ImageMagick.

Install Docker Desktop or Docker Engine with the Compose plugin and make sure Docker is running.

The following ports should be available.

| Port | Service |
| --- | --- |
| 3000 | Next.js |
| 4000 | Express and Socket.io |
| 27017 | MongoDB |
| 6379 | Redis |

From the project root, run:

```bash
docker compose up --build
```

The first build may take a few minutes. MongoDB and Redis start first, followed by the seed script, API and frontend.

Once the application is running, open:

- Staff login: http://localhost:3000/login
- API health check: http://localhost:4000/api/health

To get the sample diner link, open another terminal in the project root and run:

```bash
docker compose logs seed
```

Copy the URL printed for table T1 into your browser.

You can also sign in as a manager, navigate to Tables & QR Codes and select **Open Menu** for any table.

To stop the application:

```bash
docker compose down
```

Database contents and uploaded images are retained between restarts.

### Testing QR codes on a phone

The default configuration uses localhost. To access the application from a phone, connect both devices to the same local network and use the computer's local IP address.

For example, if the computer's IP address is `192.168.1.25`, run:

```bash
TABLETAP_HOST=192.168.1.25 docker compose up --build
```

Open `http://192.168.1.25:3000/login` on the computer, sign in as a manager and navigate to Tables & QR Codes.

Scan one of the displayed QR codes using the phone.

The frontend must be rebuilt when changing `TABLETAP_HOST` because Next.js includes the public API and socket URLs during the build.

## Running without Docker

### Requirements

- Node.js 22 or later
- npm
- MongoDB
- Redis
- ImageMagick with the `convert` command available on your PATH

Make sure MongoDB and Redis are running locally before starting the application.

### Backend

From the project root:

```bash
cd server
cp .env.example .env
npm ci
npm run seed
npm run dev
```

The API runs on `http://localhost:4000`.

The seed script prints a sample diner URL along with the staff login information.

### Frontend

Open another terminal from the project root:

```bash
cd web
cp .env.example .env.local
npm ci
npm run dev
```

The frontend runs on `http://localhost:3000`.

To run a production build of the frontend:

```bash
npm run build
npm start
```

## Demo accounts

All seeded staff accounts use the password `password123`.

| Role | Email | Starting page |
| --- | --- | --- |
| Manager | `manager@tabletap.dev` | `/admin/menu` |
| Kitchen | `kitchen@tabletap.dev` | `/kitchen` |
| Server | `server@tabletap.dev` | `/floor` |

Diners do not need an account. They access the application using a signed table link.

Use separate browser profiles or private browsing windows when testing multiple staff roles at the same time. Tabs within the same browser profile share a staff session.

## Database seeding

The seed script creates the following sample data.

- 1 restaurant
- 3 staff accounts
- 4 menu categories
- 8 menu items with dietary tags and customization options
- 6 tables with individual QR codes
- 35 historical orders covering the previous 14 days

Docker Compose runs the seed script automatically during startup.

For manual installations, run the following from the `server` directory:

```bash
npm run seed
```

If the database has already been seeded, the script preserves existing data.

To reset a manual installation to its original demo data:

```bash
SEED_FORCE=1 npm run seed
```

**Warning:** This deletes existing restaurant data and recreates the demo records.

## Environment variables

Example environment files are provided in both the `server` and `web` directories. Docker Compose supplies its own development configuration.

### Backend

`server/.env`

| Variable | Example value | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API and Socket.io port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017` | MongoDB connection |
| `DB_NAME` | `tabletap` | Database name |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis connection |
| `SESSION_SECRET` | `change-me-to-a-long-random-string` | Staff session signing |
| `TABLE_TOKEN_SECRET` | `change-me-to-a-second-long-random-string` | Table token signing |
| `WEB_ORIGIN` | `http://localhost:3000` | Allowed frontend origin |
| `PUBLIC_WEB_URL` | `http://localhost:3000` | Base URL for table QR codes |
| `UPLOAD_DIR` | `public/uploads` | Uploaded menu image directory |

### Frontend

`web/.env.local`

| Variable | Example value | Purpose |
| --- | --- | --- |
| `INTERNAL_API_URL` | `http://localhost:4000` | Server-side API requests and proxy destination |
| `NEXT_PUBLIC_API_URL` | Empty | Browser API requests through the Next.js proxy |
| `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000` | Socket.io connection |

### Docker Compose

| Variable | Default | Purpose |
| --- | --- | --- |
| `TABLETAP_HOST` | `localhost` | Host used for QR codes, frontend API requests and socket connections |

The provided secrets and demo credentials are intended for local development. Use separate random secrets for any deployment outside the development environment.

## Real-time updates

Socket.io keeps the diner, kitchen and floor views synchronized.

Staff connections join their restaurant's room. Diner connections join rooms associated with their session, table and restaurant menu.

| Event | Purpose |
| --- | --- |
| `order:new` | A new order has been submitted |
| `order:updated` | An order or item status has changed |
| `service:request` | A diner has requested assistance or the bill |
| `service:ack` | A staff member has acknowledged a request |
| `menu:updated` | Menu information has changed |
| `menu:soldout` | Item availability has changed |
| `tables:changed` | A table has been created or deleted |
| `table:closed` | A table has been closed |

When a connection is restored, the application reloads the relevant data from the API to recover updates missed while disconnected.

## Demo walkthrough

1. Open the seeded T1 diner link and browse the menu.
2. Filter by dietary preference, select a menu item, choose a modifier and add a note.
3. Add the item to the cart and submit the order.
4. Sign in as kitchen staff in another browser profile. The new ticket should appear automatically.
5. Select **Start preparing** and then **Mark ready**. The diner tracker should update as each status changes.
6. Sign in as a server and check the floor view for the ready order.
7. Request the bill from the diner page and acknowledge it from the floor view.
8. Mark the order as served and close the table.
9. Sign in as a manager to review order history and analytics.
10. Edit a menu item, upload a photo and create a new table with a QR code.
11. Open a diner menu and mark an item sold out from the kitchen. Confirm that the item becomes unavailable, then restock it.

## Additional notes

- Menu photos must be JPEG, PNG or WebP files up to 5 MB. ImageMagick creates 400x300 and 800x600 WebP versions.
- Menu prices are stored as integer cents.
- Diners must confirm updated prices if a menu item's price changes while it is in their cart.
- Closing a table ends the current visit and clears outstanding service requests.
- Analytics are cached for up to five minutes. Busiest hours are grouped in UTC.
- Requesting the bill alerts floor staff. Payment processing is outside the scope of the application.
