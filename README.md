# Cutoff Clock

Compute an evidence-based order-by time for every carrier service, capacity-aware and blackout-aware, and publish storefront delivery banners only through an approval that checks them against the computed p90 date.

![Screenshot](apps/cutoff-clock/docs/screenshot.png)


## This repository

```text
apps/cutoff-clock/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & standard

Storefront banners like "Order by Dec 18 for Christmas" are routinely typed into a CMS a month early. When a carrier adds a blackout day, a distribution centre hits 96%+ capacity, or customers misread DC local cutoffs, promises fail silently until complaints arrive.

Cutoff Clock computes business-day backoffs (`subBusinessDays`), subtracts a 2-hour DC pick/pack lead (`PICK_LEAD_H = 2`), shifts effective ship days earlier when daily capacity reaches `95%` (`FULL_AT = 0.95`), refuses any banner later than the computed p90 cutoff, and flags published banners that drift by more than 60 minutes.

## What it looks like

The home screen is **the astronomical dial** (SVG): the calendar from today to the delivery deadline sweeps around the dial while each of the 8 carrier services occupies a concentric ring. A luminous arc shows the open shipping window, a brass caliper bracket marks the p50–p90 transit spread, radial micro-bars show daily booked capacity (amber ≥85%, crimson ≥95%), dark notches mark blackout days, and a brass hand gently ticks at "now".

- **Lenses (`1`–`5`):** Last ship day, Capacity, Transit risk (p90 − p50), Surcharge, Region.
- **View as (`V`):** Planner or Manager.
- **Today panel:** Drifted banners, promises awaiting approval, days at ≥95% capacity, and services closing within 48 hours.
- **Tools:** **Winding key** (transit & cutoffs), **Escapement** (21-day capacity calendar), **Chime** (banner promise composer & approval queue), **Almanac** (blackout calendar), **Rewind** (promise audit history).
- **Accessible fallback (`L`):** Filterable carrier schedule table with DC and customer-local order-by times.

## Prerequisites

- Microsoft Fabric Apps workload enabled in a workspace on a capacity
- Edit permission on the target workspace
- Node.js 20+

## Run locally

```bash
# At the repository root
npm install

# Demo mode with deterministic seed and persona switcher (port 5238)
npm run dev -w @x10/cutoff-clock

# Connected to a Fabric workspace
npm run dev:fabric -w @x10/cutoff-clock
```

## Deploy

```bash
cd apps/cutoff-clock
npx rayfin up --workspace-id <your-workspace-id>
```

## Seed & admin setup

```bash
cd apps/cutoff-clock
npm run seed:fabric -- --admin-email you@org.com
```

The first persona (`Claire Novak`, Merchandising manager) is the default admin in demo mode. In Fabric mode, set `isAdmin` on the `Person` row for merchandising managers who approve banner promises.

## How it works

### Entities

| Entity | Purpose | Row-level security |
| --- | --- | --- |
| `CarrierService` | Carrier lanes, p50/p90 transit days, DC cutoff hour, weekend flag, surcharge | Authenticated read; create/update/delete scoped to `claims.sub.eq(item.ownerSub)` |
| `CapacityDay` | Daily capacity and booked counts per service | Authenticated read, create, and update |
| `CarrierBlackout` | Network-wide or service-specific blackout dates | Authenticated read; create/update/delete scoped to `claims.sub.eq(item.ownerSub)` |
| `DeliveryPromise` | Draft, pending, published, and superseded storefront promises | Authenticated read; create scoped to `claims.sub.eq(item.createdBySub)`; update excludes `createdBySub` |

### Domain rules & enforcement

- **Rule 1 (Last ship day):** Counts back `transitP90` (or `transitP50`) valid shipping days, skipping weekends (unless `shipsWeekends`) and blackouts.
- **Rule 2 (Order-by time):** `lastShipDay` at `cutoffHour − 2h` DC local, with customer-local offset shown.
- **Rule 3 (Capacity):** Days at ≥95% booked shift the effective last ship day to the latest earlier open shipping day, showing both dates on the ring.
- **Rule 4 (Evidence guard):** Promises later than p90 are refused; extensions (with note) and >24h tightenings require manager approval.
- **Rule 5 (Banner drift):** Published banners differing >60 minutes from recomputed effective order-by appear in Today as drifted.

## Known limits

- Manager approval gating (`approvePromise`) and admin overrides on carrier services are enforced in `src/domain/cutoff.ts` because Rayfin row policies evaluate `claims.sub` against row fields.
- Customer-local offset is set with a timezone offset selector (`DC −3h`, `DC +0h`, `DC +2h`) on the dial and list views.

## Later

- Ingest live carrier blackout bulletins and DC WMS slot counts via Fabric Data Pipelines.
- Publish approved `DeliveryPromise` records directly to storefront CMS webhooks.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 1.6 – Cutoff Clock

**Blurb:** Holiday delivery banners go stale the moment a carrier adds a blackout or a distribution centre hits 96% capacity. Built for AI at Work, Cutoff Clock maps every carrier lane onto an astronomical dial where luminous arcs track open shipping windows, radial bars expose daily dock load, and dark notches mark blackouts. Logistics planners and merchandising managers see capacity-shifted cutoffs at a glance, catch drifted storefront banners before complaints arrive, and gate every promise against p90 evidence.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
