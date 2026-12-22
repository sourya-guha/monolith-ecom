# Sanavia

**Sanavia** ("the healthy way", Latin *sana* + *via*) is an affiliate product-finder site for **health & wellbeing** products in India. Revenue comes from **Cuelinks** affiliate commissions: users compare products on Sanavia, then click out to stores.

The site is modelled on unboxparadigm.com (laptop finder): scored product cards, filters by goal / budget / spec, a price list per store, compare, wishlist, and a blog. Copy that structure, but **never** copy its branding, text, scores or visuals.

## Current state: in the middle of a pivot

This repo started as a multi-vendor marketplace. Work happens on branch `affiliate-pivot`. Tag `marketplace-v1` marks the old marketplace version.

**Legacy code to delete, not to fix or extend:**
- Cart, checkout, orders: `frontend/app/{cart,checkout,orders}`, `Order.js`.
- Seller side: `frontend/app/seller`, `seller.*` routes, controller and middleware.
- Buyer–seller chat: `chats`, `chat.*`, `ChatConversation`, `ChatMessage`, and the socket.io code in `server.js`.
- Kafka: `config/kafka.js`, `frontend/lib/kafka.ts`.
- ML recommendations: `backend/ml`, `frontend/app/recommendations`, `UserFeed`, `UserProductAffinity`.
- Customer login and OTP. Auth stays for **admin only**. The wishlist and compare list live in localStorage.

The full plan is in **`docs/specs/sanavia/`**:
- `spec.md`: requirements (FR-x), scope, and the list of stores we can link to.
- `design.md`: models, APIs, workflows W1–W6, design system.
- `tasks.md`: granular tasks T0–T7 with Verify steps.

Work one task at a time with `/next-task`, and stop at the end of each phase for the user's review. Use `/cuelinks-status` to refresh campaign data.

## Target data model (MongoDB / Mongoose)
- `Category`: name, slug, parent, filterConfig.
- `Store`: name, slug, logo, domain, cuelinksCampaignId, commission, cookie days, active.
- `Product`: title, slug, brand, categoryId, images, specs (varies by category), goals[], scores {}, pros, cons, lowestPrice. Supplements also get servingSize, servingsPerPack, pricePerServing.
- `Offer`: productId, storeId, price, mrp, inStock, storeUrl, affiliateUrl, lastCheckedAt. One product has many offers, one per store.
- `PriceHistory`, `Click` (offerId, productId, storeId, subId, referrer, ipHash), `Article` (blog), `User` (admin only).

Use slugs in URLs, never Mongo IDs. Keep `Product.lowestPrice` in sync when offers change.

## Affiliate flow
- Outbound buy buttons go to `GET /go/:offerId`. The backend logs a `Click`, then sends a 302 redirect to the stored `affiliateUrl` with a `subId`.
- Never link to stores directly from the frontend.
- Outbound links use `rel="sponsored nofollow noopener"` and `target="_blank"`.

## Cuelinks API (V3)
- Base URL: `https://developers.cuelinks.com/pub_api/v3`. Header: `Authorization: Token <key>`, with no `Bearer`.
- `GET /ping`
- `GET /campaigns`: `country_id=252` for India. Pages hold at most 30 items, whatever `per_page` says.
- `POST /links/convert`: body `{ url, subid }`, returns `data.tracking_url`. If `affiliated: false`, the campaign isn't approved.
- `GET /transactions`, `GET /reports/performance`: max 90-day range.
- `POST /campaigns/:id/request_access`: a daily limit applies. A rejection means a **3-month cooldown**.
- The key is `CUELINKS_API_KEY` in `backend/.env`. Use it **on the backend only**.
- `backend/scripts/cuelinks-campaigns.js` dumps and ranks the campaigns into `backend/data/`, which is gitignored.

## Content and compliance (health is a sensitive niche)
- **In scope:**
  - Supplements and nutrition: the main revenue driver.
  - Home health devices: BP monitors, oximeters, glucometers.
  - Fitness, sleep, wearables.
  - Later: massagers, ergonomics, purifiers, then skincare and grooming.
- **Out of scope:** makeup, prescription medicines, herbal or Ayurvedic "cure" products, fat burners and testosterone boosters, sexual wellness.
- **Claims:**
  - Never write "cures", "treats" or "prevents". Describe facts instead: ingredients, FSSAI licence, certifications, clinically validated.
  - Every page needs a "Not medical advice" disclaimer and an affiliate disclosure (footer, `/disclosure`, and near the CTAs).
- Blog and guide pages show an author, an updated date and sources. Google judges health content strictly (E-E-A-T).

## Stack and commands

**Backend** (`backend/`): Express 5, Mongoose 9, Redis, JWT, helmet, express-rate-limit, node-cron (`cron/scheduler.js`), Cloudinary.
- Run `npm run dev` (nodemon) or `npm start`.
- Seed data with `npm run seed:dummy`.
- Default port: 5000.
- Routes are mounted under `/api/*` in `server.js`.
- A central error handler sits at the end of `server.js`. Controllers should `next(err)` for unexpected errors and send 4xx responses directly.

**Frontend** (`frontend/`): Next.js 16 (App Router), React 19, Tailwind 4 + daisyUI, framer-motion, lucide-react, sonner.
- Run `npm run dev`, `npm run build` and `npm run lint`.
- The API base URL comes from `NEXT_PUBLIC_API_URL`, used in `app/lib/api.ts`.
- Site-wide `<head>` and metadata live in `app/layout.tsx`. It contains the Cuelinks site-verification meta tag. **Keep it.**
- Public pages should render on the server or use ISR, for SEO.

**Deploy:** the backend runs on Render (`render.yaml`, free tier, `rootDir: backend`). Add new environment variables, such as `CUELINKS_API_KEY`, in the Render dashboard.

## Rules
- Never commit `.env` files or API keys. Never send secrets to the frontend.
- `backend/nodemon.json` ignores `*.json` and `ml/models/*`, so editing JSON files won't restart the dev server.
- The loose files in `backend/` (`test-smtp.js`, `test_*.js`, `scratch_tf.js`, `fix_db.js`) and the root `*load-test.js` are scratch files, not part of the app.
- `backend/test.js` is the user's interview-practice file. Never delete it, edit it or commit it.
- Prefer small, phase-scoped commits on `affiliate-pivot`. Don't push to `main` without asking.
