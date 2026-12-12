# Luxe Doow

The Luxe Doow online store: React and Vite on the front, an Express API on the
back, Firebase for sign-in and data, PayPal for payments, and optional CJ
Dropshipping for fulfilment. It runs on Vercel.

## How it fits together

- **Storefront** (`src/`): shop, product pages, reviews, saved items, bag,
  checkout, order history and order tracking.
- **API** (`server/app.ts`): checkout, payments, order updates, emails and admin
  tools. On Vercel it runs from `api/index.ts`; locally from `server.ts`.
- **Prices are checked on the server.** The browser only sends product IDs and
  quantities; the server reads prices from Firestore, captures the PayPal
  payment, checks the amount and lowers stock.
- **Store admin** (`/admin`): sales overview, orders, products, suppliers and
  customer messages. Only accounts with `role: "ADMIN"` in `users/{uid}` can open it.

## Set up

1. Copy `.env.example` to `.env` and fill it in. Add the same values in Vercel.
2. In Firebase:
   - Deploy the rules and indexes: `firebase deploy --only firestore`.
   - Authentication > Settings > Authorized domains: add your Vercel domain.
   - Sign in on the site once, then in Firestore set `users/<your uid>.role` to `ADMIN`.
   - For order emails, install the **Trigger Email from Firestore** extension
     and point it at the `mail` collection and your SMTP provider.
3. Open `/admin` > Products and add your products. New products start hidden.

## Run locally

```
npm install
npm run dev
```

`npm run build` builds the site and the server; `npm run lint` type-checks.
