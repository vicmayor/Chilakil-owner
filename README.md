# Chilakil Owner

Mobile-first owner app for **Chilakil To Go**. Two operations are tracked as separate businesses and **never silently combined**:

| ID | Name | Type | Timezone |
| --- | --- | --- | --- |
| `glendale` | Glendale Restaurant | restaurant | America/Phoenix |
| `avondale` | Avondale Food Trailer | trailer | America/Phoenix |

The location switcher (**ALL / GLENDALE / AVONDALE**) sits on every financial screen. **ALL** shows each location labeled, plus optional totals marked **Combined total (Glendale + Avondale)**. A single location shows only that store.

Phase 1 UI, auth, and the assistant are still here. Sales days and DoorDash weeks can now be imported into Postgres. There are still **no live DoorDash, Uber Eats, Grubhub, Square, Meta, or bank API calls** — reports are posted to the ingest API. Integration rows store env var *names* (`secretRef`), never secret values.

## Run locally

Postgres is required. Pick one:

**Docker**

```bash
docker compose up -d
```

**Neon dev database**

Create a Neon branch and copy its pooled URL into `DATABASE_URL` and its direct URL into `DIRECT_URL`.

Then:

```bash
cp .env.example .env
# Fill in AUTH_SECRET, INGEST_TOKEN, and OWNER_PASSWORD.
# Generate secrets with: openssl rand -base64 32
# For the local demo dataset, set SEED_SAMPLE=true

npm install
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

Or `npm run setup && npm run dev` after `.env` is filled in.

Open [http://localhost:3000](http://localhost:3000). On iPhone Safari: Share → Add to Home Screen. The PWA manifest and PNG icons are included.

### Owner login

`npx prisma db seed` creates the owner from `OWNER_EMAIL` and `OWNER_PASSWORD`. Both are required. The app does not ship a demo password. Re-running the seed updates that owner's password to the current `OWNER_PASSWORD`.

Set `SEED_SAMPLE=true` only when you want the local demo financials. Those rows are marked `source = sample` and show a SAMPLE badge. Production should leave `SEED_SAMPLE` unset.

### Reset the local database

```bash
npm run db:reset
```

## Stack

- Next.js App Router + TypeScript + Tailwind CSS v4
- PostgreSQL via Prisma (`DATABASE_URL` at runtime, `DIRECT_URL` for migrations)
- Signed HTTP-only JWT session (`jose` + `bcryptjs`). `NEXTAUTH_SECRET` is accepted as an alias for `AUTH_SECRET`
- Optional OpenAI for the assistant (`OPENAI_API_KEY`). If unset, answers are deterministic from the database

Keep location-scoped rows (`locationId` on sales, expenses, labor, messages, etc.). Do not add unscoped “company total” tables that skip the switcher.

## Deploy to Vercel + Neon

Do this from the Vercel dashboard. Nothing in this repo deploys itself.

1. Import the GitHub repo as a Vercel project (Next.js). The build command is `npm run build`, which runs `prisma generate`, `prisma migrate deploy`, and `next build`.
2. In the Vercel project, open **Storage** (or Integrations) and add **Neon** from the Marketplace. Create the database and connect it to this project.
3. Copy the Neon URLs into Vercel environment variables for Production (and Preview, if you want preview databases):
   - `DATABASE_URL` = the **pooled** Neon URL
   - `DIRECT_URL` = the **unpooled / direct** Neon URL (`DATABASE_URL_UNPOOLED` or `POSTGRES_URL_NON_POOLING` in the Neon integration)
4. Set the rest of the required variables (same values are not stored in git):

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled Postgres URL |
| `DIRECT_URL` | Yes | Direct Postgres URL for migrations |
| `AUTH_SECRET` | Yes | `openssl rand -base64 32` |
| `INGEST_TOKEN` | Yes | Bearer token for `/api/ingest/*`. Same generator |
| `OWNER_EMAIL` | Yes | Used by the one-time seed, not by the Vercel build |
| `OWNER_PASSWORD` | Yes | At least 10 characters. Used by the one-time seed |
| `OWNER_NAME` | No | Defaults to Victor Mayorga |
| `APP_URL` | No | Public URL, for example `https://your-app.vercel.app` |
| `OPENAI_API_KEY` | No | Assistant only. Leave unset to use local analysis |
| `NEXTAUTH_SECRET` | No | Optional alias of `AUTH_SECRET` |
| `SEED_SAMPLE` | No | Leave **unset** in production |

5. Deploy. The first deploy applies `prisma/migrations`.
6. Create the owner once, from your machine, pointed at the production database. Do not put the password in the Vercel build command.

```bash
DATABASE_URL="postgresql://…" \
DIRECT_URL="postgresql://…" \
OWNER_EMAIL="owner@chilakil.com" \
OWNER_PASSWORD="…" \
OWNER_NAME="Victor Mayorga" \
npx prisma db seed
```

Leave `SEED_SAMPLE` unset for that command. It upserts the two locations and the owner, refreshes the food cost workbook, and does not load demo sales.

7. Add to the iPhone Home Screen from Safari. Confirm the icon is the Chilakil mark.

## Import daily sales and delivery weeks

`POST /api/ingest/daily-sales`, `POST /api/ingest/doordash-weekly`, and `POST /api/ingest/ubereats-weekly` require `Authorization: Bearer $INGEST_TOKEN`. Each accepts one JSON object, a JSON array, or `{ "records": [ ... ] }`. CSV is accepted when `Content-Type` is `text/csv`. Unknown locations are rejected. A store id must match the location or the whole request is rejected and nothing is written. DoorDash stores are `32669627` Glendale and `27859030` Avondale. Uber Eats stores are `91bb8a8e-e9c5-5c0d-88a0-671cb75faf20` Glendale and `a4232345-3850-5bb6-92bf-27434a445d64` Avondale (Uber may label that store Phoenix). `weekEnd` must be six days after `weekStart`. Re-posting the same location and date (or location and week start) updates that row. Uber Eats fee fields keep the statement sign, and `errorCharges` may be null.

```bash
npm run ingest -- daily-sales examples/daily-sales.json
npm run ingest -- doordash-weekly examples/doordash-weekly.csv
npm run ingest -- ubereats-weekly examples/ubereats-weekly.json
```

Example files live in `examples/`. `source` cannot be `sample` on these endpoints; that value is only for the local demo seed.

`POST /api/ingest/daily-sales` also accepts optional customer counts on each record: `newCustomers`, `returningCustomers`, and `identifiedCustomers`. Each is a non-negative integer for that location and Phoenix date. Omit the field, or send `null`, when Square did not count it — the row stores null and the sales screen shows a dash. `0` is a real zero, not a dash. Payloads that leave the fields out still import. Re-posting the same location and date replaces the stored counts, so a later payload that omits them clears them. Glendale and Avondale stay on separate rows. The ALL view adds a labeled combined total only when every location in that view has a number.

## Employee hours

The Employees screen pulls Sunday–Saturday pay periods from the Chilakil Team API. It does not edit or approve hours. Set `CHILAKIL_TEAM_API_KEY`. The base URL defaults to `https://team.chilakiltogo.com`; set `CHILAKIL_TEAM_API_URL` only to point somewhere else. `CHILAKIL_TEAM_API_TOKEN` is used only when the key is unset. If neither secret is set, the screen says **Not connected** and Sync now is hidden.

Sync now, and `GET` or `POST /api/sync/employee-hours`, read:

`GET {base}/api/v1/hours?periodStart=YYYY-MM-DD&location=glendale|avondale|all`

with `Authorization: Bearer $CHILAKIL_TEAM_API_KEY`. The key is not put in the URL. The sync asks for `location=all` for the current Phoenix week and the previous seven weeks. `periodStart` must be a Sunday. A successful response replaces that week’s rows for the requested location. `401`, `400`, `503`, and network errors leave the last stored week in place, record the error, and keep the last successful sync time.

Rows are stored per employee id, location, and period. Each day can contain several shift segments, keyed by `shiftId` and date. Hours keep up to six decimals. `unpaidBreakMinutes` is already deducted from `hours`. An empty `breaks` array with `breakTimesRecorded: false` is not “no break”. Open shifts have `clockOut: null` and `hours: 0`; they are listed and not counted. `grossPayEstimate` and `appliedHourlyRates` are stored as Team sent them. Approval status is for the whole period and covers both locations. The same employee id may have a row at both locations. ALL shows those locations as separate labeled blocks. Labor % is that location’s gross pay estimate divided by its Square gross for the same dates. The estimate excludes overtime, tips, and taxes.

The sync route is for cron. It accepts `Authorization: Bearer $CRON_SECRET` or `Authorization: Bearer $INGEST_TOKEN`. It does not use the team token as its own password. The same request also pulls inventory and adds an `inventory` object to the JSON. Hours still succeed if inventory is forbidden.

```bash
curl -X POST -H "Authorization: Bearer $INGEST_TOKEN" "$APP_URL/api/sync/employee-hours"
```

## Inventory

The Inventory screen is a read-only copy of the current Chilakil Team catalog. It uses the same `CHILAKIL_TEAM_API_KEY` and base URL as hours. Team must also have `inventory:read` turned on for that key (Team → Owner API). A valid hours key without that permission returns 403. The screen then keeps the last good report and shows: Activa el permiso de inventario en Team → Owner API.

Opening `/inventory`, reloading that page, and the nav Refresh button on that page pull Team on the server before the screen renders. That pull times out after 8 seconds. If the last successful sync is under 60 seconds old and is not stale, the page skips the network and shows the stored rows. A timeout, `401`, `403`, `400`, `405`, `503`, or network error leaves those rows in place, keeps the previous Last synced time, and marks the screen stale.

Sync now and `POST /api/sync/inventory` always call Team. They are not on the 60-second skip. Run the POST every 15 minutes during the day from an external scheduler. This app does not start that schedule.

Sync now, `POST /api/sync/inventory`, and the hours sync route read:

`GET {base}/api/v1/inventory?location=glendale|avondale|all`

There is no pay period. `generatedAt` is the report time, not the last count. A successful response replaces only the locations in that response. Syncing Glendale does not delete Avondale. Unknown quantities stay null and show as Sin contar. Pound quantities are already in pounds. Summary chips can overlap, and ALL shows two labeled blocks.

A product is pending once when its status is low, out, or unreviewed, or its purchase is needed. Recent alerts list only low and out. Each line uses `lastUpdatedAt` and names the location. Category ids such as `supplies` and `protein` use catalog labels. An unknown id is shown as sent.

`401`, `403`, `400`, `405`, `503`, and network errors leave the last rows in place.

```bash
curl -X POST -H "Authorization: Bearer $INGEST_TOKEN" "$APP_URL/api/sync/inventory"
```

On production, apply the inventory tables with `npx prisma migrate deploy` before the first sync. The migration is `20261008100000_team_inventory`.

Suggestions (run-out, low-stock, anomalies) are deterministic. They do not call an LLM. Each sync also tries `GET {base}/api/v1/inventory-events?location=&since=` with the same Owner key. `since` is epoch milliseconds. A 404 means Team has not shipped that route yet: Owner then records a status snapshot only when the product’s status, purchase, or delivery changes. Glendale and Avondale stay in separate history rows. The migration `20261205120000_inventory_suggestions` adds those tables and does not change existing ones.

The same inventory cron also pulls Square order lines when `SQUARE_GLENDALE_ACCESS_TOKEN` / `SQUARE_GLENDALE_LOCATION_ID` or the Avondale pair is set. The token needs the Square scope `ORDERS_READ`. No new secret name is required. `POST /api/sync/square-orders` does the same pull on its own. Lines are stored per location. Link a Square item name to inventory products on the Inventory screen (one plate can use several products). Daily sales imports are unchanged and still have no item lines.

## Food cost workbook

The Food Cost screen reads `Ingredient`, `Recipe`, `RecipeIngredient`, and `MenuItem` rows imported from `data/chilakil-to-go-food-cost.xlsx` (Ingredient Prices, Recipe Costing, and Menu Summary). The workbook is shared pricing, so the seed copies it onto both Glendale and Avondale. Blank purchase costs stay blank. The importer does not fill Al Pastor, Chicken, or any other empty price.

`npx prisma db seed` refreshes that import even when `SEED_SAMPLE` is unset. Each workbook row has a stable `sourceKey` per location. Re-running updates those ingredients, recipes, and menu items and replaces their recipe lines. It does not insert a second copy, and it leaves other menu rows (the sample menu) in place.

When Victor updates the Excel file:

1. Replace `data/chilakil-to-go-food-cost.xlsx` with the new workbook. Keep the sheet names Ingredient Prices, Recipe Costing, Menu Summary, and How to Use.
2. From the repo root, with `DATABASE_URL`, `DIRECT_URL`, `OWNER_EMAIL`, and `OWNER_PASSWORD` set, run `npx prisma db seed`.

Menu summary food cost uses the recipe sheet’s line costs, including the cached $0 to-go box line. Base cost with onion and cilantro uses the ingredient price list, so that box is included at its list price. The target is the Menu Summary “TARGET FOOD COST” cell (30%).

## Modules

Bottom tabs: **Home · Sales · Inbox · Ask · More**. More opens the full grid.

1. Dashboard — today’s gross, delivery, estimated net after fees, labor, estimated food cost, order count, average ticket, alerts
2. Sales — channel mix, 5-day trend, recent tickets
3. DoorDash / 4. Uber Eats / 5. Grubhub — per-location daily summaries + secret-ref placeholders. DoorDash and Uber Eats also show merchant weeks, one card per location. ALL is the only view that adds a labeled combined total.
6. Expenses
7. Food Cost — theoretical vs purchases, menu food-cost %, recipe breakdown, ingredient prices, 30% target, and protein add-ons
8. Menu & Recipes
9. Customer Messages — EN/ES chrome; sensitive types require owner Approve / Edit / Reject
10. Reviews
11. Marketing
12. Employees — pay-period hours pulled from the team API, gross pay estimate, and labor % of that location’s Square sales
13. AI Assistant — queries seeded data; respects the location filter

## Customer messages (approval gate)

AI may draft a reply. The app **must not send** without owner approval when the message is a complaint, refund, allergy question, large catering request, or otherwise flagged sensitive. Those rows have `requiresOwnerApproval = true` and `sensitive = true`. The detail screen shows the draft plus **Approve & send**, **Save draft**, and **Reject**.

## AI Assistant

`POST /api/assistant` loads a snapshot from Prisma for the current location scope, then:

1. If `OPENAI_API_KEY` is set, asks the model to answer **only from that snapshot**
2. Otherwise (or on LLM failure) uses rule-based analysis of the same snapshot

It never invents live platform API results. The snapshot `source` field says so.

## Schema (core)

- `Location` — stable ids `glendale` / `avondale`
- `DailySales` + `Order` — channel mix: `in_store | doordash | ubereats | grubhub | other`
- `DailySalesRecord` — one imported Phoenix day per location (unique on location + date)
- `DoorDashWeeklyReport` — one DoorDash merchant week per location (unique on location + week start)
- `UberEatsWeeklyReport` — one Uber Eats merchant week per location (unique on location + week start)
- `DeliverySummary` — per location + platform + date
- `DailyOps` — labor hours/cost, theoretical food cost, actual purchases, targets
- `Expense`, `Ingredient`, `Recipe`, `RecipeIngredient`, `MenuItem` — workbook rows are keyed by `sourceKey`; a blank purchase cost stays null
- `FoodCostProfile` — per-location workbook target (30%) and costing caveat
- `CustomerMessage` — `language` `en|es`, sensitivity flags, draft/approved reply
- `Review`, `MarketingCampaign`, `Employee`, `Shift`
- `EmployeeHoursPeriod`, `EmployeeHoursDay`, `EmployeeHoursBreak`, `EmployeeHoursAppliedRate`, `EmployeeHoursOpenShift`, `TeamHoursSyncState` — one employee’s Sunday–Saturday hours for one location, keyed by employee id, with shift segments, unpaid break minutes, applied rates, and open shifts. Period status covers both locations. Read-only in this app.
- `IntegrationConfig` — `secretRef` env var name only
- `Alert`, `AiThread`, `AiMessage`, `User`

Seed covers **today (America/Phoenix)** plus four prior days for both locations, with deliberately different volume so switching ALL / GLENDALE / AVONDALE is obvious.

Today’s seeded shape (Phoenix “today”, not a fixed calendar date):

| | Glendale | Avondale |
| --- | --- | --- |
| Gross | $5,842.50 | $2,418.75 |
| Delivery | $1,986.00 | $1,654.00 |
| Net after fees | $5,278.94 | $1,950.99 |
| Labor | $1,312 | $486 |
| Theoretical food | $1,694.33 | $773.99 |
| Orders | 127 | 61 |

## Env vars

See `.env.example`. Required: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `INGEST_TOKEN`, `OWNER_EMAIL`, `OWNER_PASSWORD`. Optional: `OPENAI_API_KEY`, `APP_URL`, `OWNER_NAME`, `SEED_SAMPLE`, `CRON_SECRET`, `CHILAKIL_TEAM_API_URL`, `CHILAKIL_TEAM_API_KEY`, `CHILAKIL_TEAM_API_TOKEN`. Future per-location placeholders: `DOORDASH_*`, `UBEREATS_*`, `GRUBHUB_*`, `SQUARE_*`, `META_*`, `BANKING_*`.

`DailySales` is still the channel-level sample mix. Imported days live in `DailySalesRecord` (unique on location + Phoenix date). DoorDash merchant weeks live in `DoorDashWeeklyReport` and Uber Eats merchant weeks live in `UberEatsWeeklyReport` (each unique on location + week start). The dashboard uses `DailySalesRecord` for today when a row exists.

## Tests

```bash
npm test
```

Location isolation helpers: ALL returns both ids; a single scope never includes the other store; combined totals keep an explicit label.
