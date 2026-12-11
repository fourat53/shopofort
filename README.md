# Shopofort

A full-stack, production-ready e-commerce platform built with **Next.js 16**, **React 19**, **Prisma 7**, and **PostgreSQL**. Shopofort combines a polished customer storefront with a powerful admin back office: browsing, instant search, carts, ratings, online payments, and a complete CRUD dashboard for managing the entire catalog and order lifecycle.

### 🔗 Live demo

> **Try the project here: [https://shopofort.vercel.app](https://shopofort.vercel.app)**

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
  - [Customer storefront](#customer-storefront)
  - [Cart and checkout](#cart-and-checkout)
  - [Admin back office](#admin-back-office)
  - [Platform and developer experience](#platform-and-developer-experience)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment variables](#environment-variables)
  - [Database setup](#database-setup)
  - [Run the app](#run-the-app)
- [Available scripts](#available-scripts)
- [Testing the app](#testing-the-app)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [License](#license)

---

## Overview

Shopofort is a modern clothing and accessories storefront (with departments for **Men**, **Women**, and **Kids**) backed by a generic, metadata-driven admin panel. The storefront focuses on a fast, responsive shopping experience, while the admin panel exposes every database entity — products, categories, users, carts, orders, payments, and their line items — through a single reusable data-table system with filtering, sorting, pagination, validation, and image uploads.

Authentication is handled by **Kinde**, payments by **Konnect** (Tunisian payment gateway, TND), and product/user images by **UploadThing**. The whole application is written in **TypeScript**, validated with **Zod**, styled with **Tailwind CSS v4** and **shadcn/ui**, and formatted/linted with **Biome**.

## Features

### Customer storefront

- **Landing page** with hero section, popular categories, trending products, and newsletter signup.
- **Product catalog** with responsive grid, server-side pagination, and category filtering.
- **Categories** grouped by audience (`Men`, `Women`, `Kids`) and rendered as visual cards.
- **Product detail pages** with an image gallery/carousel, brand, description, available colors and sizes, stock status, and price.
- **Product ratings** — signed-in customers can rate products from 1 to 5; aggregate ratings and vote counts are stored and displayed.
- **Instant search** with a debounced navbar search box that queries names, brands, and descriptions, supports multi-word terms, and shows live product previews.
- **Shopping cart** with quantity controls, per-line totals, a subtotal summary, and empty-state handling.
- **Dark / light / system theme** support with a theme switcher and persisted preference.
- **Responsive design** across mobile, tablet, and desktop, with shared layout, navbar, and footer components.
- **Typography and UI** powered by Geist/Oxanium fonts, Tabler icons, Tailwind CSS v4, and shadcn/ui primitives.

### Cart and checkout

- **Stock-aware cart operations** — cart items are validated against inventory, and quantities can be increased, decreased, or removed.
- **Konnect payment integration**:
  - Payment initiation in **TND**, with amounts converted to millimes and a 60-minute payment lifespan.
  - Sandbox and production environments selected via `KONNECT_ENVIRONMENT`.
  - Hosted Konnect checkout via a generated `payUrl`.
- **Order creation and inventory reservation** inside a **serializable Prisma transaction**, with automatic retries on write conflicts.
- **Idempotent payment reconciliation**:
  - Webhook endpoint (`/api/payments/webhook`) plus on-demand status sync.
  - Handles `PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`, and `REFUNDED` states.
  - Cancels superseded payment attempts, restores inventory on cancellation/refund, and marks paid orders as `PROCESSING`.
- **Cart integrity protection** — a SHA-256 hash of the cart is stored with each payment so the cart is only cleared if it has not changed since checkout started.
- **Human-friendly result pages** at `/checkout/result` for successful, failed, cancelled, refunded, pending, and unknown payments.
- **Clear error handling** for empty carts, insufficient stock, unavailable payment service, and missing configuration.

### Admin back office

Accessible at `/admin` and protected by the Kinde `ADMIN_ACCESS` permission.

- **Analytics dashboard** with:
  - Total products, orders, revenue, and pending orders.
  - Top-rated products, most-purchased products, low-stock products, and never-purchased products.
  - Revenue-by-month area chart, orders-by-status pie chart, and top-categories breakdown (Recharts).
- **Generic entity management** for `users`, `products`, `categories`, `carts`, `cart items`, `orders`, and `order items`.
- **Reusable data table** with:
  - Column sorting (ascending/descending).
  - Rich filtering per entity (text, ranges, enums, dates, booleans, foreign keys).
  - Pagination with configurable page sizes.
  - Create, edit, and delete dialogs.
  - Image thumbnails, color/size badges, and entity-specific cells.
- **Zod validation** on both read schemas and create/edit forms, with inline field-level error messages.
- **Server Actions** for all mutations, with cache revalidation via Next.js cache tags.
- **Image uploads** through UploadThing for product galleries and user avatars, including multi-image selection and reordering.
- **User management** backed by the **Kinde Management API** using a machine-to-machine (M2M) client, so users can be listed, searched, suspended, and updated without duplicating identities locally.
- **Consistent admin shell** with a collapsible sidebar, page titles, filter/create actions, loading skeletons, and global toasts.

### Platform and developer experience

- **Type-safe end to end** with generated Prisma types and TypeScript.
- **Zod-powered validation** shared between forms and server actions.
- **Server Components and Server Actions** used throughout for fast data fetching and progressive enhancement.
- **Centralized entity metadata** (`lib/entity/*`) that drives forms, table headers, schemas, and filters from a single source of truth.
- **Biome** for fast formatting, linting, and import sorting; TypeScript checks via `tsc --noEmit`.
- **Seed script** that generates categories, products, carts, cart items, orders, and order items for local development.
- **Production deployment** on Vercel.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Components, Server Actions) |
| UI runtime | [React 19](https://react.dev) |
| Language | [TypeScript](https://www.typescriptlang.org) |
| Styling | [Tailwind CSS v4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com), `tw-animate-css` |
| Components | Radix UI, Tabler Icons, Embla Carousel, Recharts |
| Database | [PostgreSQL](https://www.postgresql.org) |
| ORM | [Prisma 7](https://www.prisma.io) with the PostgreSQL driver adapter (`@prisma/adapter-pg`) |
| Authentication | [Kinde](https://kinde.com) (`@kinde-oss/kinde-auth-nextjs`) with M2M Management API |
| Payments | [Konnect](https://konnect.network) (TND, sandbox/production) |
| File uploads | [UploadThing](https://uploadthing.com) |
| Validation | [Zod 4](https://zod.dev) |
| Notifications | [Sonner](https://sonner.emilkowal.ski) |
| Tooling | [Biome](https://biomejs.dev), pnpm, tsx |

## Architecture

Shopofort follows the Next.js App Router conventions with a clear split between the public storefront and the protected admin area:

```text
app/
├── (client)/          # Public storefront (shared navbar + footer)
│   ├── page.tsx       # Home
│   ├── products/      # Catalog + product details
│   ├── categories/    # Category listing + category products
│   ├── cart/          # Shopping cart
│   └── checkout/      # Payment result page
├── admin/             # Protected admin area (sidebar shell)
│   ├── dashboard/     # Analytics dashboard
│   └── [entity]/      # Generic CRUD pages for every entity
└── api/
    ├── auth/          # Kinde auth routes
    ├── payments/      # Konnect webhook
    ├── search/        # Live product search
    └── uploadthing/   # UploadThing file router
```

- **Server Actions** (`actions/`) own all database mutations and queries, keeping client components thin.
- **Entity metadata** (`lib/entity/`) declares the fields, headers, forms, filters, and Zod schemas for each entity, which the generic admin table consumes at runtime.
- **Payments** (`lib/payment/`) encapsulate the Konnect API client, status resolution, pricing, and transactional order/payment lifecycle.
- **Route protection** is enforced in `proxy.ts` via Kinde middleware: `/admin/*` requires the `ADMIN_ACCESS` permission, and `/cart` requires authentication.

## Data model

The Prisma schema models a complete commerce domain:

| Model | Purpose |
| --- | --- |
| `Category` | Product category, unique per name + audience (`Men`, `Women`, `Kids`). |
| `Product` | Name, brand, price, inventory, description, colors, sizes, images, rating, and vote count. |
| `ProductRating` | One rating per user per product (composite primary key). |
| `Cart` | One cart per user, with a cached total price. |
| `CartItem` | Product line with quantity, optional color and size. |
| `Order` | Order header with date, total, status, and owner. |
| `OrderItem` | Snapshot of purchased product lines with quantity, color, and size. |
| `Payment` | Konnect reference, pay URL, amount, currency, status, failure reason, cart hash/snapshot, and raw gateway response. |

Enums cover product colors, product sizes (`XS`–`XXL`), order statuses (`PENDING`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`), payment statuses (`PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`, `REFUNDED`), and audiences (`Men`, `Women`, `Kids`).

## Project structure

```text
.
├── actions/                    # Server Actions (cart, orders, products, payments, users, dashboard)
├── app/                        # App Router routes, layouts, and API handlers
├── components/
│   ├── cards/                  # Product, category, cart, and dashboard cards
│   ├── data-table/             # Reusable data table, cells, tooltips, pagination
│   ├── dialogs/                # Create, edit, delete, filter, and list dialogs
│   ├── forms/                  # Generic create/edit/filter forms
│   ├── form-items/             # Reusable form inputs (select, date picker, upload, slider, …)
│   ├── home/                   # Landing page sections
│   ├── navbar/                 # Client navbar, user menu, search
│   ├── sidebar/                # Admin sidebar
│   └── ui/                     # shadcn/ui primitives
├── hooks/                      # Shared React hooks
├── lib/
│   ├── entity/                 # Entity metadata: types, fields, headers, forms, schemas, data
│   ├── functions/              # Server/client helpers
│   ├── payment/                # Konnect client, pricing, payment lifecycle
│   ├── uploadthing/            # UploadThing file router and client helpers
│   ├── env.ts                  # Environment variable validation
│   ├── prisma.ts               # Prisma client + PostgreSQL adapter
│   └── utils.ts
├── prisma/
│   ├── schema.prisma           # Data model
│   ├── migrations/             # SQL migrations
│   └── seed.ts                 # Development seed script
├── providers/                  # Kinde and theme providers
├── proxy.ts                    # Kinde middleware / route protection
└── next.config.ts
```

## Getting started

### Prerequisites

- **Node.js** 20 or newer
- **pnpm** (the project ships a `pnpm-lock.yaml` and `pnpm-workspace.yaml`)
- A **PostgreSQL** database (local, Docker, Neon, Supabase, etc.)
- A **[Kinde](https://kinde.com)** application (plus an M2M application for the Management API)
- An **[UploadThing](https://uploadthing.com)** project
- A **[Konnect](https://konnect.network)** sandbox account for payments (optional for browsing the catalog)

### Installation

```bash
git clone <repository-url>
cd shopofort
pnpm install
```

`pnpm install` runs `prisma generate` automatically via the `postinstall` script.

### Environment variables

Create a `.env` file in the project root. Shopofort reads the following variables:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma and the seed script. |
| `KINDE_CLIENT_ID` | Yes | Kinde application client ID. |
| `KINDE_CLIENT_SECRET` | Yes | Kinde application client secret. |
| `KINDE_ISSUER_URL` | Yes | Kinde issuer URL (also used for the Management API token endpoint). |
| `KINDE_SITE_URL` | Yes | Public base URL of the app, e.g. `http://localhost:3000` or `https://shopofort.vercel.app`. |
| `KINDE_POST_LOGIN_REDIRECT_URL` | Yes | Where users land after sign-in. |
| `KINDE_POST_LOGOUT_REDIRECT_URL` | Yes | Where users land after sign-out. |
| `M2M_KINDE_CLIENT_ID` | Yes | Kinde machine-to-machine client ID for the Management API. |
| `M2M_KINDE_CLIENT_SECRET` | Yes | Kinde machine-to-machine client secret. |
| `UPLOADTHING_TOKEN` | Yes | UploadThing project token (v7 uses a single token). |
| `KONNECT_API_KEY` | For payments | Konnect API key. |
| `KONNECT_WALLET_ID` | For payments | Konnect receiver wallet ID. |
| `KONNECT_ENVIRONMENT` | For payments | `sandbox` or `production`. |

> Missing required variables fail fast with a clear error via `checkedEnvVar()`.

### Database setup

Apply the schema and (optionally) seed sample data:

```bash
# Create/apply migrations
pnpm prisma migrate dev

# Or push the schema without creating a migration
pnpm push

# Generate the Prisma client
pnpm generate

# Seed categories, products, carts, orders, and order items
pnpm seed
```

The seed script clears the commerce tables and creates a realistic dataset using the demo brands, product names, images, and categories defined in `lib/entity/data.ts`. It also attempts to seed carts and orders for users returned by the Kinde Management API.

To inspect data visually:

```bash
pnpm studio
```

### Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the storefront and [http://localhost:3000/admin](http://localhost:3000/admin) for the admin panel.

> Admin access requires the `ADMIN_ACCESS` permission on your Kinde user. Without it, the middleware redirects `/admin/*` requests to the home page.

## Available scripts

| Script | Description |
| --- | --- |
| `pnpm dev` | Start the Next.js development server. |
| `pnpm build` | Build the application for production. |
| `pnpm start` | Start the production server. |
| `pnpm format` | Format the codebase with Biome. |
| `pnpm lint` | Lint and auto-fix with Biome. |
| `pnpm check` | Run Biome checks with fixes. |
| `pnpm check:ts` | Type-check with `tsc --noEmit`. |
| `pnpm generate` | Generate the Prisma client. |
| `pnpm push` | Push the Prisma schema to the database. |
| `pnpm pull` | Introspect the database into the Prisma schema. |
| `pnpm seed` | Run the Prisma seed script. |
| `pnpm studio` | Open Prisma Studio. |

## Testing the app

The deployed version is available at:

### 👉 **[https://shopofort.vercel.app](https://shopofort.vercel.app)**

Suggested manual test flows:

1. **Browse** the home page, categories, and product catalog; use pagination and open a product detail page.
2. **Search** from the navbar (at least two characters) and verify live results across names, brands, and descriptions.
3. **Sign in** with Kinde, open a product, and submit a rating.
4. **Add products** to the cart, adjust quantities, and verify totals and stock behavior.
5. **Checkout** to be redirected to Konnect, then verify the payment result page and updated order status.
6. **Admin** (requires `ADMIN_ACCESS`): review the dashboard, create/edit/delete products and categories, filter and sort tables, upload images, and inspect orders and payments.

## Deployment

Shopofort is designed for **Vercel**:

1. Import the repository into Vercel.
2. Add all environment variables listed above to the project settings.
3. Point `KINDE_SITE_URL`, `KINDE_POST_LOGIN_REDIRECT_URL`, and `KINDE_POST_LOGOUT_REDIRECT_URL` at the deployed domain.
4. Ensure the Konnect webhook URL is reachable at `https://<your-domain>/api/payments/webhook` and set `KONNECT_ENVIRONMENT` appropriately.
5. Run database migrations against the production database (`prisma migrate deploy`) and deploy.

The current production deployment lives at **[shopofort.vercel.app](https://shopofort.vercel.app)**.

## Roadmap

- [ ] Replace PostgreSQL `contains` search with a dedicated search engine (e.g. Elasticsearch) for better relevance and typo tolerance.
- [ ] Add automated tests (unit tests for payment/pricing logic, integration tests for checkout, and end-to-end tests with Playwright).
- [ ] Add payment retries and richer notifications/emails for order and payment transitions.
- [ ] Expand category coverage (e.g. shoes, underwear, socks, bags, hats, scarves, gloves, belts).
- [ ] Move media storage to an S3-compatible bucket for larger catalogs and custom image transformations.
- [ ] Add customer-facing order history and tracking pages.
- [ ] Harden rate limiting and abuse protection on public API routes.

## License

This project is proprietary and shared for demonstration purposes. Please contact the author before reusing or redistributing the code.
