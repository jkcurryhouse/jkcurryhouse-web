# JK Curryhouse — The Real Indian Kitchen

Full-stack restaurant website for JK Curryhouse, Chippenham (SN15 1HA).

## Tech Stack
- **Frontend:** Next.js 14 + TypeScript + Tailwind CSS
- **Database:** AWS RDS PostgreSQL (via Prisma ORM)
- **Auth:** AWS Cognito (Phase 2)
- **Payments:** Stripe (Phase 4)
- **Email:** AWS SES (Phase 3+)
- **Storage:** AWS S3 (Phase 6)
- **Hosting:** AWS Amplify
- **CDN:** AWS CloudFront
- **DNS:** AWS Route 53

## Development Setup

```bash
npm install
cp .env.local.example .env.local
# Fill in .env.local with your values

npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project Structure

```
app/
  page.tsx              # Homepage
  menu/page.tsx         # Full menu page
  reservations/         # Phase 3
  order/                # Phase 4
  offers/               # Phase 5
  allergens/            # Allergen info
  privacy/              # Privacy policy
components/
  layout/               # Navbar, Footer
  home/                 # Hero, About, OpeningHours, etc.
  menu/                 # MenuClient (filtered menu)
lib/
  menu-data.ts          # Static menu data + allergens
  utils.ts              # Helpers
prisma/
  schema.prisma         # Full DB schema
```

## Build Phases

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Foundation — Homepage + Menu | ✅ Done |
| 2 | Authentication (AWS Cognito) | 🔜 Week 3 |
| 3 | Reservations | 🔜 Week 4 |
| 4 | Online Ordering + Stripe | 🔜 Week 5-6 |
| 5 | Offers & Personalisation | 🔜 Week 7 |
| 6 | Admin Panel | 🔜 Week 8 |
| 7 | Polish & GDPR Compliance | 🔜 Week 9 |
| 8 | Testing & Launch | 🔜 Week 10 |

## Shared database with the POS (important)

The website and the in-restaurant POS (`jkcurryhouse-pos`) use the **same RDS PostgreSQL
database**:

- **Menu:** one menu. Edits in either admin show on both, and an item marked out of stock on
  the till shows as "Sold out" here and can't be ordered.
- **Orders:** website orders go to the restaurant's kitchen display as soon as Stripe confirms
  payment. As the kitchen works through them, the order's status here moves to Preparing, then
  Ready, then Delivered.
- **Offers:** one set of discount codes, valid online and/or in the restaurant.

**Schema and migrations live in the POS repo.** Here, only run `npx prisma generate`. Never run
`prisma db push`: it would drop the POS tables. See `Notes.txt`.

What changed in this repo for the shared database:

| Change | Why |
|---|---|
| `/menu`, `/order` and the home page read dishes from the database (`lib/menu.ts`) instead of the static list | So POS and admin edits, prices and "sold out" show immediately |
| `POST /api/orders` prices the basket on the server (`lib/order-pricing.ts`) | The browser's prices, delivery fee and discount are no longer trusted |
| Orders are matched to Stripe by PaymentIntent id; `lib/order-payment.ts` marks them paid | The old webhook matched on amount + time, which could mark the wrong order |
| `/api/orders/[id]/confirm` checks with Stripe before marking an order paid | It used to mark any order paid without checking, which would send unpaid orders to the kitchen |
| Admin status changes also update the POS kitchen status | The kitchen display and the website admin stay in step |
| Offer validation checks `active`, start date, usage limit and channel | Shared rules with the POS |
| `GET /api/orders` returns website orders only unless `?channel=all` | The POS admin covers till orders |

## Deployment (AWS Amplify)

1. Push to GitHub
2. Connect repo in AWS Amplify Console
3. Set environment variables in Amplify
4. Amplify auto-builds on every push to `main`

See `amplify.yml` for the build config.
