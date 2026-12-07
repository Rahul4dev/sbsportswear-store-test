# S.B. Sportswear Inc.

Responsive apparel storefront with an administrator dashboard, customer accounts, an SQLite API, SKU inventory, customer carts, Stripe hosted checkout, COD checkout, orders, returns, shipping, invoices, resources, and editable CMS pages.

## Requirements

- Node.js 22.9 or newer (the API uses the built-in `node:sqlite` module and Node's env-file option)
- npm

## Local setup

1. Install frontend dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set a long random `JWT_SECRET`, an admin email, and an admin password of at least 12 characters. `STORE_CURRENCY` must match `REACT_APP_CURRENCY` and the prices entered in the admin. The initial admin account is created on first API startup.
3. Start the API in one terminal with `npm run server`.
4. Start the React app in another terminal with `npm start`.
5. Open `http://localhost:3000`. Sign in with the admin credentials from `.env` to open `/admin`.

The local API uses `server/data/sportswear.sqlite` and stores uploaded files under `server/data/uploads`. Both are ignored by Git. Back up these directories when running a store with real orders.

## Feature overview

- Admin: create and publish products, images, categories, subcategories, brands, SKU variants, specifications, wholesale prices, and inventory; manage customer pricing tiers, orders, tracking numbers, returns, shipping fees, homepage banners, downloadable resources, CMS content, and SEO fields.
- Customer: register/sign in, update profile and billing/shipping addresses, request wholesale access, maintain a per-account cart, pay with Stripe Checkout or COD, see order/payment status and invoices, and request eligible returns.
- Storefront: search and filter by category, subcategory, brand, size, color, and stock; sort prices; browse product details and available variants; calculate shipping and COD totals at checkout.
- Payment: Stripe-hosted one-time checkout and cash on delivery. The API creates pending orders, reserves stock, and marks Stripe payments paid only from a signature-verified webhook. Card details never pass through this application.

## Production notes

Run the API on a persistent Node host with HTTPS and persistent storage. Set `NODE_ENV=production`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_URL` (exact frontend origin), `PUBLIC_APP_URL` (public HTTPS storefront URL), `STORE_CURRENCY`, and `PORT`. Build the frontend with `REACT_APP_API_URL` set to the public API origin and `REACT_APP_CURRENCY` matching `STORE_CURRENCY`. Keep Stripe keys only in the API host environment. Set `STRIPE_SECRET_KEY` to your live secret key and configure a Stripe webhook at `https://YOUR_API_HOST/api/stripe/webhook` with `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded`; place its signing secret in `STRIPE_WEBHOOK_SECRET`. Test keys and webhook signing secret should be used locally first. Configure database backups and a production email service before relying on password reset or order email notifications; those services are not included in this project.

### Stripe launch checklist

1. Open/activate a Stripe account in the country where the business is legally registered, finish identity/business verification, connect the settlement bank account, and confirm that the account can accept the intended customer cards and presentment currency.
2. Add the test `sk_test_...` key to the API host's local `.env`; never add it to React variables or commit it. Set the storefront URL and matching `STORE_CURRENCY` / `REACT_APP_CURRENCY` values.
3. Run the storefront and API over HTTPS where possible. Use Stripe's test mode to place successful, declined, cancelled, and expired test checkouts.
4. For local webhook testing, install Stripe CLI and forward events to `http://localhost:5000/api/stripe/webhook`; copy the CLI webhook signing secret to `STRIPE_WEBHOOK_SECRET`.
5. Before launch, create the webhook endpoint in Stripe Dashboard with the event list above, then save that endpoint's signing secret on the API host. Make sure Stripe can reach the API publicly over HTTPS.
6. Switch the API secret key to the live `sk_live_...` value, verify the production webhook is receiving events, and run a low-value real transaction/refund check. The application does not currently automate refunds or send order/payment emails.
