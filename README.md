# Jainin's Online Store — Cloudflare

One storefront for all Jainin's businesses, running on **Cloudflare Workers + Static Assets + D1**.

- `public/` — customer storefront (`/`) and staff dashboard (`/staff`)
- `src/worker.js` — API (`/api/*`)
- `wrangler.toml` — already points at your D1 database **jainins-store** (`f1111b18-0fd7-4280-ad1f-e9eec4817cfa`, APAC)
- `schema.sql`, `seed.sql` — **already applied** to that database. Do not run `schema.sql` against the live database again: it drops every table.

## Deploy (one time, from your computer)

Needs Node.js 20+.

```bash
cd jainins-store
npx wrangler login                 # opens Cloudflare in your browser
npx wrangler secret put SETUP_KEY  # type any long secret phrase; used once to create the owner account
npx wrangler deploy
```

Wrangler prints the live address, e.g. `https://jainins-store.<your-subdomain>.workers.dev`.

## First run

1. Open `https://…/staff`, expand **First-time setup**, enter the SETUP_KEY and create the owner (admin) account.
2. **Staff → Add account**: one *Branch staff* login per store (each sees only its own orders, menu, messages), plus a *Shop assistant* login for the shared customer inbox.
3. **Settings**: put each store's real GCash/bank details, phone and delivery fee.
4. **Menu**: replace the sample items and prices. Tick *Shared* for items that should appear at every branch of the same brand (e.g. both cafes).

## Custom domain

Cloudflare dashboard → Workers & Pages → jainins-store → Settings → Domains & Routes → Add custom domain.

## How it works

| Need | Where |
|---|---|
| One customer account (email or mobile + location) for all stores | `/#/account` |
| One cart across stores → split into one order per store | checkout |
| Online payment, manually verified | customer enters GCash/bank reference → branch clicks *Verify paid* / *Reject* |
| Branch-only access | staff role `merchant` is locked to its `merchant_id` |
| Admin sends an order to a branch | staff `/staff#/new`; *Send to another branch* on any order |
| Thermal dispatch checklist | order page → *Print checklist (58mm thermal)*; tick items as they're packed |
| Message a store or the shop assistant | `/#/messages`; assistant can forward into a store's thread |
| Bistro venue/buffet | `/#/reserve` — ₱450/pax, min 30 pax, ≥3 days ahead (enforced) |

To change Bistro rules, edit the constants at the top of `src/worker.js`, then `npx wrangler deploy`.

## Local development

```bash
npx wrangler d1 execute jainins-store --local --file=schema.sql
npx wrangler d1 execute jainins-store --local --file=seed.sql
echo 'SETUP_KEY=dev' > .dev.vars
npx wrangler dev
```
