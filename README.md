# LuxeFlow (LuxeDoow)

Luxury dropshipping storefront: React 19 + Vite + Tailwind on the front end, an Express server for payments (PayPal), supplier fulfilment (CJ Dropshipping) and Gemini AI features, with Firebase Auth + Firestore for data.

Live site: https://luxe-flow-uyts.vercel.app/

## Run locally

Prerequisites: Node.js 20+

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the keys you need (`GEMINI_API_KEY`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `ADMIN_EMAILS`, ...).
3. `npm run dev` → http://localhost:3000

Production: `npm run build && npm start`.

## How checkout works

1. The browser sends only product IDs and quantities to `POST /api/paypal/create-order` (signed-in users only).
2. The server prices the cart from `src/data/catalog.ts`, creates the PayPal order and saves a `PENDING` order in Firestore under the buyer's UID.
3. After approval, `POST /api/paypal/capture-order` captures the payment, checks that the amount paid matches, stores the shipping address PayPal collected, marks the order `PAID` and hands it to CJ for fulfilment.

Clients can't create orders directly (see `firestore.rules`).

## Roles

API routes check the Firebase ID token sent in `Authorization: Bearer <token>` (the front end adds it automatically through `src/lib/api.ts`).

| Route group | Who can use it |
|---|---|
| Checkout, concierge chat | any signed-in user |
| AI copywriting / localisation / ads, CJ product search | `ADMIN` or `SELLER` |
| All orders, CJ token setup, tracking sync, profit guardian | `ADMIN` |
| Recommendations, health | public (rate-limited) |

Roles come from `users/{uid}.role` in Firestore, or from the `ADMIN_EMAILS` env var.

## Deploying Firestore rules

```
firebase deploy --only firestore:rules
```

## Deploying on Vercel

`vercel.json` serves the Vite build as static files and routes every `/api/*` request to `api/index.ts`, which runs the same Express app as local dev. Set these in **Vercel → Project → Settings → Environment Variables**:

| Variable | Where to get it |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → Project settings → Service accounts → Generate new private key (paste the whole JSON on one line) |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | developer.paypal.com → Apps & Credentials (**Live** tab for real money) |
| `PAYPAL_MODE` | `live` for real payments, `sandbox` for testing |
| `ADMIN_EMAILS` | your own (verified) email |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | aistudio.google.com |
| `CJ_ACCESS_TOKEN` (optional) | or connect it from the Seller dashboard |

Redeploy after changing env vars (`PAYPAL_CLIENT_ID` is baked into the front-end build).

## Go-live checklist

- [ ] Fill in `src/config/business.ts` (legal name, address, support email). It feeds the Privacy, Terms, Returns, Shipping and Contact pages.
- [ ] Have the policy pages reviewed for your country. They're a starting template, not legal advice.
- [ ] Replace the demo products in `src/data/catalog.ts` with real products, real prices and the CJ `externalId` (variant ID) for each. Fulfilment needs the `externalId`.
- [ ] Set all the Vercel env vars above, with `PAYPAL_MODE=live`.
- [ ] Deploy the Firestore rules: `firebase deploy --only firestore:rules`.
- [ ] Firebase Console → Authentication → Settings → Authorized domains: add your Vercel domain and any custom domain.
- [ ] Do one sandbox purchase end to end, then one small live purchase, and refund it.
- [ ] Optional: custom domain in Vercel, then update `siteUrl` in `business.ts`, `public/robots.txt` and `public/sitemap.xml`.
