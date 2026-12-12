# Luxe Doow

The Luxe Doow online store: React and Vite on the front, an Express API on the
back, Firebase for sign-in and data, Razorpay (UPI, cards, net banking) and
cash on delivery for rupee prices, PayPal for pounds and dollars, and optional CJ
Dropshipping for fulfilment. It runs on Vercel.

## How it fits together

- **Storefront** (`src/`): shop, product pages, reviews, saved items, bag,
  checkout, order history and order tracking.
- **API** (`server/app.ts`): checkout, payments, order updates, emails and admin
  tools. On Vercel it runs from `api/index.ts`; locally from `server.ts`.
- **Prices are checked on the server.** The browser only sends product IDs and
  quantities; the server reads prices from Firestore, checks the payment
  signature and amount with Razorpay or PayPal, and lowers stock. A Razorpay
  webhook confirms payments even if the customer closes the page.
- **Cash on delivery** is off until you turn it on in `/admin` > Store status,
  where you set the largest order and any extra fee. It needs an Indian
  address, a 6-digit PIN code and a mobile number, and allows 2 open cash
  orders per customer.
- **Store admin** (`/admin`): sales overview, orders, products, suppliers and
  customer messages. Only accounts with `role: "ADMIN"` in `users/{uid}` can open it.
  Only you sell here: customers can browse and buy, never list products.
- **Adding a product** (`/admin` > Products > Add product): import from CJ by
  product ID (name, photos and every option with its CJ variant ID), write the
  story (or rewrite it with AI), set the price and see what you keep after your
  cost, shipping and the payment fee, upload photos, close-ups and a 360° turn,
  then Save draft or Publish. Your costs are stored in `product_private`, which
  only admins can read.
- **Product page**: the piece floats in a lit glass case; if the product has
  8 or more turn frames, scrolling turns it all the way round (desktop only,
  never with reduced motion). Options, close-ups, details table, reviews and a
  buy bar that follows you down the page.
- **Refunds**: open an order in `/admin` > Orders and use Refund. It sends the
  money back through Razorpay or PayPal (full or part), can put the items back
  in stock, and emails the customer.
- **Tracking**: every morning at 09:00 India time Vercel runs
  `/api/cron/sync-tracking`, which fetches tracking numbers from CJ for orders
  CJ is preparing and emails customers when their order ships.

## Set up

1. Copy `.env.example` to `.env` and fill it in. Add the same values in Vercel.
2. In Firebase:
   - Deploy the rules and indexes: `firebase deploy --only firestore,storage`.
     `firebase.json` targets the store's named Firestore database; rules on the
     `(default)` database do nothing for this site.
   - Storage (for photo uploads): Build > Storage > Get started. Firebase needs
     the pay-as-you-go Blaze plan for Storage; small stores usually stay in the
     free allowance. Without it, paste image addresses instead of uploading.
   - Authentication > Settings > Authorized domains: add your Vercel domain.
   - Sign in on the site once, then in Firestore set `users/<your uid>.role` to `ADMIN`.
   - For order emails, install the **Trigger Email from Firestore** extension
     and point it at the `mail` collection and your SMTP provider.
3. In Vercel, add `CRON_SECRET` (any long random string) so the daily tracking check can run.
4. In Razorpay: finish KYC, copy the live API keys into Vercel, and add the
   webhook described in `.env.example`.
5. Open `/admin` > Products and add your products. Set the currency to INR,
   and add an MRP to show a discount. New products start hidden.

## Turn-on-scroll photos

For the 360° turn, photograph the product on a turntable against a plain dark
background: 24 to 72 shots evenly spaced round one full turn, same camera
position, same size, named in order (`frame-01.jpg` … `frame-36.jpg`). Upload
them all at once under "Turn on scroll"; they are sorted by file name. Keep each
under about 200 KB (1200 px wide JPEG or WebP) so the turn loads fast.

## Run locally

```
npm install
npm run dev
```

`npm run build` builds the site and the server; `npm run lint` type-checks.
