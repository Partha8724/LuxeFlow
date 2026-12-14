import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import crypto from 'crypto';
// Modular imports work the same whether the server runs as ES modules (Vercel,
// tsx) or CommonJS (the esbuild bundle). `import * as admin` does not.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldPath, FieldValue, getFirestore } from 'firebase-admin/firestore';
// Relative imports end in .js because Vercel runs this file as a plain ES module.
import { firebaseConfig } from './firebaseConfig.js';
import { CJError, cleanSettings, countryCode, createCJ, parsePid, priceFromCost, type DropshipSettings } from './cj.js';
import { GEMINI_MODEL, StoreIntelligenceEngine } from '../src/StoreIntelligenceEngine.js';

/**
 * Firebase Admin.
 * On Google Cloud the default credentials are picked up automatically.
 * Anywhere else (Vercel, a VPS, your laptop) set FIREBASE_SERVICE_ACCOUNT
 * to the JSON of a service account key from the Firebase console.
 */
function initFirebaseAdmin() {
  if (getApps().length) return;
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccount) {
    initializeApp({
      credential: cert(JSON.parse(serviceAccount)),
      projectId: firebaseConfig.projectId,
    });
  } else {
    initializeApp({ projectId: firebaseConfig.projectId });
  }
}
initFirebaseAdmin();

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(firebaseConfig.firestoreDatabaseId)
  : getFirestore();

const PAYPAL_API = process.env.PAYPAL_MODE === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

let genAI: GoogleGenerativeAI | null = null;
let intelligenceEngine: StoreIntelligenceEngine | null = null;

function getGemini() {
  if (!genAI && process.env.GEMINI_API_KEY) genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  return genAI;
}

function getIntelligenceEngine() {
  if (!intelligenceEngine && process.env.GEMINI_API_KEY) {
    intelligenceEngine = new StoreIntelligenceEngine(process.env.GEMINI_API_KEY, db);
  }
  return intelligenceEngine;
}

// Razorpay takes UPI, cards, net banking and wallets for prices in rupees.
const RAZORPAY_API = 'https://api.razorpay.com/v1';
const razorpayConfigured = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
const razorpayLive = () => (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_');

function razorpay() {
  return axios.create({
    baseURL: RAZORPAY_API,
    auth: { username: process.env.RAZORPAY_KEY_ID || '', password: process.env.RAZORPAY_KEY_SECRET || '' },
    timeout: 15000,
  });
}

function hmacHex(secret: string, data: string | Buffer) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

function sameHex(a: string, b: string) {
  const left = Buffer.from(a || '', 'utf8');
  const right = Buffer.from(b || '', 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

// Cash on delivery and its limits are set by the admin in the store settings.
interface PaymentSettings {
  codEnabled: boolean;
  codLimit: number;
  codFee: number;
}
const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = { codEnabled: false, codLimit: 5000, codFee: 0 };

async function getPaymentSettings(): Promise<PaymentSettings> {
  const snap = await db.collection('settings').doc('payments').get();
  const data = snap.data() || {};
  return {
    codEnabled: data.codEnabled === true,
    codLimit: Number.isFinite(Number(data.codLimit)) && Number(data.codLimit) > 0 ? Number(data.codLimit) : DEFAULT_PAYMENT_SETTINGS.codLimit,
    codFee: Number.isFinite(Number(data.codFee)) && Number(data.codFee) >= 0 ? Number(data.codFee) : DEFAULT_PAYMENT_SETTINGS.codFee,
  };
}

const paypalConfigured = () => Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

async function getPayPalAccessToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const response = await axios.post(`${PAYPAL_API}/v1/oauth2/token`, 'grant_type=client_credentials', {
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return response.data.access_token as string;
}

// CJ Dropshipping client (see server/cj.ts): renews its own token.
const cj = createCJ(db);

async function getDropshipSettings(): Promise<DropshipSettings> {
  const snap = await db.collection('settings').doc('dropship').get();
  return cleanSettings(snap.data() || {});
}

// ---------------------------------------------------------------------------
// Auth helpers: every request that touches orders or admin tools must carry a
// Firebase ID token in the Authorization header ("Bearer <token>").
// ---------------------------------------------------------------------------
interface AuthedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in first.' });
  try {
    req.user = await getAuth().verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

async function isAdminUid(uid: string) {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && snap.data()?.role === 'ADMIN';
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  await requireUser(req, res, async () => {
    try {
      if (await isAdminUid(req.user!.uid)) return next();
      res.status(403).json({ error: 'Admin access only.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
}

const errorMessage = (error: any) =>
  error?.response?.data?.message || error?.response?.data?.error_description || error?.message || 'Unexpected error';

interface ShippingAddress {
  name: string;
  street: string;
  city: string;
  /** State or province; CJ needs it to ship. */
  state?: string;
  postcode: string;
  country: string;
  phone?: string;
}

/** Keeps only the address fields we use, trimmed to sensible lengths. */
function cleanAddress(a: ShippingAddress): ShippingAddress {
  const t = (v: any, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return { name: t(a.name, 100), street: t(a.street, 300), city: t(a.city, 100), state: t(a.state, 100), postcode: t(a.postcode, 20), country: t(a.country, 60), phone: t(a.phone, 30) };
}

function validShipping(s: any): s is ShippingAddress {
  return s && ['name', 'street', 'city', 'postcode', 'country'].every((k) => typeof s[k] === 'string' && s[k].trim().length > 0);
}

const isIndia = (country: string) => /^(india|in|bharat)$/i.test(country.trim());
const validPincode = (pin: string) => /^[1-9][0-9]{5}$/.test(pin.replace(/\s/g, ''));
const validIndianMobile = (phone?: string) => /^(\+?91|0)?[6-9][0-9]{9}$/.test((phone || '').replace(/[\s-]/g, ''));

interface CartLine {
  productId: string;
  /** The chosen option, when the product has options. */
  variantId: string | null;
  name: string;
  price: number;
  quantity: number;
  image: string;
  externalId: string | null;
}

type PricedCart =
  | { ok: true; lines: CartLine[]; currency: string; total: number }
  | { ok: false; status: number; error: string };

/**
 * Reads the price and stock of every item from Firestore. The browser only
 * sends product ids and quantities, so a customer can't change what they pay.
 */
async function priceCart(items: unknown): Promise<PricedCart> {
  if (!Array.isArray(items) || items.length === 0) return { ok: false, status: 400, error: 'Your bag is empty.' };
  if (items.length > 50) return { ok: false, status: 400, error: 'Your bag has too many items.' };

  const lines: CartLine[] = [];
  let currency: string | null = null;

  // The same product and option may only appear once, so stock checks add up.
  const seen = new Set<string>();
  for (const item of items as { productId: string; variantId?: string; quantity: number }[]) {
    const quantity = Math.floor(Number(item?.quantity));
    if (!item?.productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
      return { ok: false, status: 400, error: 'Invalid quantity in your bag.' };
    }
    const lineId = `${item.productId}::${item.variantId || ''}`;
    if (seen.has(lineId)) return { ok: false, status: 400, error: 'Your bag lists the same item twice. Please refresh the page.' };
    seen.add(lineId);

    const snap = await db.collection('products').doc(String(item.productId)).get();
    const product = snap.data();
    if (!snap.exists || !product || product.status === 'out_of_stock' || product.status === 'draft') {
      return { ok: false, status: 409, error: `${product?.name || 'An item'} is no longer available.` };
    }
    if (typeof product.stock === 'number' && product.stock < quantity) {
      return { ok: false, status: 409, error: `Only ${product.stock} of ${product.name} left.` };
    }

    // Products with options must be bought as one of those options.
    const variants: any[] = Array.isArray(product.variants) ? product.variants : [];
    let variant: any = null;
    if (variants.length > 0) {
      variant = variants.find((v) => v?.id === item.variantId) || null;
      if (!variant) return { ok: false, status: 409, error: `Choose an option for ${product.name} again; the one in your bag is no longer sold.` };
      if (typeof variant.stock === 'number' && variant.stock < quantity) {
        return { ok: false, status: 409, error: variant.stock === 0 ? `${product.name} (${variant.name}) is sold out.` : `Only ${variant.stock} of ${product.name} (${variant.name}) left.` };
      }
    }

    if (currency && product.currency !== currency) {
      return { ok: false, status: 400, error: 'Items in different currencies must be bought separately.' };
    }
    currency = product.currency;
    const price = variant && Number(variant.price) > 0 ? Number(variant.price) : Number(product.price);
    lines.push({
      productId: snap.id,
      variantId: variant ? String(variant.id) : null,
      name: variant ? `${product.name} (${variant.name})` : product.name,
      price,
      quantity,
      image: product.images?.[0] || '',
      externalId: (variant && variant.externalId) || product.externalId || null,
    });
  }

  const total = Math.round(lines.reduce((sum, l) => sum + l.price * l.quantity, 0) * 100) / 100;
  return { ok: true, lines, currency: currency as string, total };
}


// ---------------------------------------------------------------------------
// Order emails. Each email is written to the Firestore "mail" collection in the
// format of Firebase's "Trigger Email from Firestore" extension, which sends it
// through your own SMTP provider. Without the extension installed, the
// documents simply wait there and nothing is sent.
// ---------------------------------------------------------------------------
const STORE_NAME = 'Luxe Doow';
const siteUrl = () => (process.env.SITE_URL || '').replace(/\/$/, '');

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

async function queueEmail(to: string | null | undefined, subject: string, lines: string[]) {
  if (!to) return;
  const text = lines.join('\n');
  const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#111">${lines
    .map((l) => (l ? `<p style="margin:0 0 12px">${escapeHtml(l)}</p>` : ''))
    .join('')}</div>`;
  try {
    await db.collection('mail').add({
      to,
      message: { subject, text, html },
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    console.error('Could not queue email', e);
  }
}

function orderSummaryLines(orderId: string, order: any) {
  const items = (order.items || []).map((i: any) => `${i.quantity} x ${i.name} - ${money(i.price * i.quantity, order.currency)}`);
  const trackUrl = siteUrl() ? `${siteUrl()}/track?order=${encodeURIComponent(orderId)}` : '';
  return [
    `Order number: ${orderId}`,
    ...items,
    order.codFee ? `Cash on delivery fee: ${money(Number(order.codFee), order.currency)}` : '',
    `Total: ${money(Number(order.total), order.currency)}${order.paymentProvider === 'cod' ? ' (to pay on delivery)' : ''}`,
    trackUrl ? `Track your order: ${trackUrl}` : '',
  ];
}

const STATUS_EMAIL: Record<string, { subject: string; intro: string }> = {
  CONFIRMED: { subject: 'Your order is confirmed', intro: 'Thank you for your order. Please keep the total below ready to pay when it is delivered.' },
  PAID: { subject: 'Thank you for your order', intro: 'We have received your payment and your order is confirmed.' },
  SHIPPED: { subject: 'Your order is on its way', intro: 'Good news: your order has been sent.' },
  COMPLETED: { subject: 'Your order has been delivered', intro: 'Your order is marked as delivered. We hope you enjoy it.' },
  CANCELLED: { subject: 'Your order has been cancelled', intro: 'Your order has been cancelled. If you were charged, the refund goes back to your original payment method.' },
  REFUNDED: { subject: 'Your refund is on its way', intro: 'We have refunded your order to your original payment method. Banks usually show it within 5 to 7 working days.' },
};

async function emailOrderStatus(orderId: string, order: any, status: string) {
  const template = STATUS_EMAIL[status];
  if (!template) return;
  const lines = [
    `Hi ${order.shippingAddress?.name || 'there'},`,
    template.intro,
    status === 'SHIPPED' && order.trackingNumber ? `Tracking number: ${order.trackingNumber}${order.carrier ? ` (${order.carrier})` : ''}` : '',
    ...orderSummaryLines(orderId, order),
    `Thank you for shopping with ${STORE_NAME}.`,
  ];
  await queueEmail(order.buyerEmail, `${template.subject} | ${STORE_NAME}`, lines);
}

async function emailStoreOwnerNewOrder(orderId: string, order: any) {
  const owner = process.env.STORE_OWNER_EMAIL;
  if (!owner) return;
  const a = order.shippingAddress || {};
  await queueEmail(owner, `New order ${orderId} | ${STORE_NAME}`, [
    order.paymentProvider === 'cod' ? 'A new cash on delivery order has been placed.' : 'A new order has been paid.',
    ...orderSummaryLines(orderId, order),
    `Customer: ${order.buyerEmail || 'unknown'}`,
    `Deliver to: ${[a.name, a.street, a.city, a.postcode, a.country].filter(Boolean).join(', ')}`,
  ]);
}

/** Puts the items of a cancelled order back into stock, where the product tracks it. */
/**
 * Changes stock for one order line, on the product and on its option when
 * either tracks stock. delta is negative when selling, positive when restoring.
 */
async function adjustStock(item: any, delta: number) {
  const ref = db.collection('products').doc(item.productId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data();
    if (!data) return;
    const update: Record<string, any> = {};
    if (typeof data.stock === 'number') {
      const next = Math.max(0, data.stock + delta);
      update.stock = next;
      if (next === 0 && delta < 0) update.status = 'out_of_stock';
      if (next > 0 && delta > 0 && data.status === 'out_of_stock') update.status = 'active';
    }
    if (item.variantId && Array.isArray(data.variants)) {
      let changed = false;
      const variants = data.variants.map((v: any) => {
        if (v?.id !== item.variantId || typeof v.stock !== 'number') return v;
        changed = true;
        return { ...v, stock: Math.max(0, v.stock + delta) };
      });
      if (changed) update.variants = variants;
    }
    if (Object.keys(update).length) tx.update(ref, update);
  });
}

async function restoreStock(order: any) {
  await Promise.all((order.items || []).map((item: any) => adjustStock(item, item.quantity)));
}


/**
 * Asks CJ where an order is. Adds the tracking number and marks the order as
 * shipped (emailing the customer) once CJ has dispatched it, and as delivered
 * when CJ says it arrived. Returns what changed.
 */
async function syncCJOrder(orderId: string): Promise<{ cjStatus: string; trackingNumber: string | null; changed: string | null }> {
  const ref = db.collection('orders').doc(orderId);
  const order = (await ref.get()).data();
  if (!order) throw Object.assign(new Error('Order not found.'), { status: 404 });
  const cjOrderId = order.fulfilment?.cjOrderId || order.supplierOrderId;
  if (!cjOrderId) throw Object.assign(new Error('This order has not been sent to CJ yet.'), { status: 400 });

  const d = await cj.order(cjOrderId);
  const update: Record<string, any> = { 'fulfilment.cjStatus': d.status, 'fulfilment.checkedAt': FieldValue.serverTimestamp() };
  let changed: string | null = null;
  if (d.trackNumber && !['SHIPPED', 'COMPLETED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
    Object.assign(update, { status: 'SHIPPED', trackingNumber: d.trackNumber, carrier: d.logisticName || order.carrier || null, updatedAt: FieldValue.serverTimestamp() });
    if (d.trackingUrl) update.trackingUrl = d.trackingUrl;
    changed = 'SHIPPED';
  } else if (d.trackNumber && !order.trackingNumber) {
    Object.assign(update, { trackingNumber: d.trackNumber, carrier: d.logisticName || order.carrier || null });
  }
  if (d.status === 'DELIVERED' && ['PROCESSING', 'SHIPPED'].includes(order.status) && changed !== 'SHIPPED') {
    Object.assign(update, { status: 'COMPLETED', updatedAt: FieldValue.serverTimestamp() });
    changed = 'COMPLETED';
  }
  if (d.status === 'CANCELLED') update['fulfilment.state'] = 'cancelled';
  if (['UNSHIPPED', 'SHIPPED', 'DELIVERED'].includes(d.status) && order.fulfilment?.state === 'sent') update['fulfilment.state'] = 'paid';
  await ref.update(update);
  if (changed) await emailOrderStatus(orderId, { ...order, ...update, trackingNumber: update.trackingNumber || order.trackingNumber, carrier: update.carrier || order.carrier }, changed);
  return { cjStatus: d.status, trackingNumber: d.trackNumber || order.trackingNumber || null, changed };
}

/**
 * Sends the CJ items of an order to CJ: picks the shipping method (your
 * preferred one when CJ offers it, otherwise the cheapest), creates the CJ
 * order and, when asked, pays it from your CJ balance. Safe to call twice:
 * an order already at CJ is never sent again.
 */
async function sendOrderToCJ(orderId: string, opts: { logisticName?: string; pay?: boolean } = {}) {
  const ref = db.collection('orders').doc(orderId);
  const settings = await getDropshipSettings();

  // Claim the order so a webhook and a button press can't both send it.
  const order: any = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const o = snap.data();
    if (!o) throw Object.assign(new Error('Order not found.'), { status: 404 });
    if (o.fulfilment?.cjOrderId || o.supplierOrderId) throw Object.assign(new Error('This order is already at CJ.'), { status: 409 });
    const started = o.fulfilment?.state === 'sending' ? o.fulfilment.startedAt?.toMillis?.() ?? 0 : 0;
    if (started && Date.now() - started < 2 * 60 * 1000) throw Object.assign(new Error('This order is being sent to CJ right now.'), { status: 409 });
    if (!['PAID', 'CONFIRMED', 'PROCESSING'].includes(o.status)) throw Object.assign(new Error('Only paid or confirmed orders can be sent to CJ.'), { status: 400 });
    tx.update(ref, { 'fulfilment.state': 'sending', 'fulfilment.startedAt': FieldValue.serverTimestamp(), 'fulfilment.error': null });
    return o;
  });

  try {
    const lines = (order.items || []).filter((i: any) => i.externalId).map((i: any, n: number) => ({ vid: String(i.externalId), quantity: Number(i.quantity) || 1, lineId: `${orderId}-${n + 1}` }));
    if (lines.length === 0) throw Object.assign(new Error('None of the items in this order come from CJ.'), { status: 400 });
    const address = order.shippingAddress as ShippingAddress;
    const cc = countryCode(address?.country || '');
    if (!cc) throw Object.assign(new Error(`CJ needs a country it recognises; this address says "${address?.country || ''}". Edit the order address first.`), { status: 400 });

    let logisticName = opts.logisticName || '';
    let shippingUsd: number | null = null;
    if (!logisticName) {
      const options = await cj.freight(lines, cc, settings.fromCountryCode);
      if (options.length === 0) throw new Error(`CJ has no shipping method from ${settings.fromCountryCode} to ${cc} for these items.`);
      const chosen = options.find((o) => o.name.toLowerCase() === settings.preferredLogistic.toLowerCase()) || options[0];
      logisticName = chosen.name;
      shippingUsd = chosen.priceUsd;
    }

    const created = await cj.createOrder({
      orderNumber: orderId,
      address,
      email: order.buyerEmail,
      logisticName,
      fromCountryCode: settings.fromCountryCode,
      items: lines,
      pay: false,
    });
    if (!created.cjOrderId) throw new Error('CJ did not return an order number.');

    const fulfilment: Record<string, any> = {
      state: 'sent',
      cjOrderId: created.cjOrderId,
      cjStatus: created.status || 'CREATED',
      logisticName,
      shippingUsd,
      amountUsd: created.amountUsd,
      lines: lines.length,
      sentAt: FieldValue.serverTimestamp(),
      error: null,
      payError: null,
    };
    const pay = opts.pay ?? settings.autoPay;
    if (pay) {
      try {
        await cj.payBalance(created.cjOrderId);
        fulfilment.state = 'paid';
        fulfilment.paidAt = FieldValue.serverTimestamp();
      } catch (e: any) {
        fulfilment.payError = `Created at CJ but not paid: ${errorMessage(e)}. Top up your CJ balance, then press Pay.`;
      }
    }
    await ref.update({
      fulfilment,
      supplierOrderId: created.cjOrderId,
      ...(['PAID', 'CONFIRMED'].includes(order.status) ? { status: 'PROCESSING' } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { cjOrderId: created.cjOrderId, logisticName, paid: fulfilment.state === 'paid', payError: fulfilment.payError };
  } catch (e: any) {
    await ref.update({ 'fulfilment.state': 'failed', 'fulfilment.error': errorMessage(e), 'fulfilment.failedAt': FieldValue.serverTimestamp() }).catch(() => {});
    throw e;
  }
}

async function payCJOrder(orderId: string) {
  const ref = db.collection('orders').doc(orderId);
  const order = (await ref.get()).data();
  const cjOrderId = order?.fulfilment?.cjOrderId || order?.supplierOrderId;
  if (!cjOrderId) throw Object.assign(new Error('This order has not been sent to CJ yet.'), { status: 400 });
  if (order?.fulfilment?.state === 'paid') return { already: true };
  try {
    await cj.payBalance(cjOrderId);
  } catch (e: any) {
    await ref.update({ 'fulfilment.payError': `Not paid: ${errorMessage(e)}` });
    throw e;
  }
  await ref.update({ 'fulfilment.state': 'paid', 'fulfilment.paidAt': FieldValue.serverTimestamp(), 'fulfilment.payError': null });
  return { already: false };
}

// ------------------------------------------------------------ CJ catalogue

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Shipping estimate in US dollars for one unit, to the store's main country. */
async function estimateShipping(vid: string, s: DropshipSettings): Promise<{ usd: number; method: string | null }> {
  try {
    const options = await cj.freight([{ vid, quantity: 1 }], s.defaultCountryCode, s.fromCountryCode);
    const chosen = options.find((o) => o.name.toLowerCase() === s.preferredLogistic.toLowerCase()) || options[0];
    return chosen ? { usd: chosen.priceUsd, method: chosen.name } : { usd: 0, method: null };
  } catch {
    return { usd: 0, method: null };
  }
}

/** A CJ product priced by your rules, ready to preview or save. */
async function buildImport(pid: string, s: DropshipSettings) {
  const p = await cj.product(pid);
  if (!p.name) throw Object.assign(new Error('CJ did not return that product. Check the link or ID.'), { status: 404 });
  const variants = p.variants.slice(0, 60);
  const ship = variants[0] ? await estimateShipping(variants[0].vid, s) : { usd: 0, method: null };
  const priced = variants.map((v) => ({ ...v, ...priceFromCost(v.costUsd, ship.usd, s) }));
  const base = priced.length ? priced.reduce((m, v) => (v.price < m.price ? v : m), priced[0]) : { ...priceFromCost(p.costUsd, ship.usd, s), costUsd: p.costUsd };
  const samePrice = priced.every((v) => v.price === base.price);
  return { p, ship, priced, base, samePrice };
}

async function importCJProduct(pid: string, s: DropshipSettings, opts: { publish: boolean; category?: string }) {
  // Never import the same CJ product twice.
  const existing = await db.collection('products').where('supplierId', '==', pid).limit(1).get();
  if (!existing.empty) throw Object.assign(new Error('This CJ product is already in your shop.'), { status: 409, productId: existing.docs[0].id });

  const { p, ship, priced, base, samePrice } = await buildImport(pid, s);
  const single = priced.length <= 1;
  const totalStock = priced.reduce((sum, v) => sum + (typeof v.stock === 'number' ? v.stock : 0), 0);
  const ref = db.collection('products').doc(`cj-${slug(p.name) || 'product'}-${pid.slice(-6).toLowerCase()}`);
  await ref.set({
    name: p.name.slice(0, 200),
    tagline: '',
    description: p.description.slice(0, 5000) || p.name,
    price: base.price,
    ...(base.mrp ? { mrp: base.mrp } : {}),
    currency: s.currency,
    images: p.images,
    category: (opts.category || p.category || 'New').slice(0, 40),
    status: opts.publish ? (totalStock > 0 || priced.every((v) => v.stock == null) ? 'active' : 'out_of_stock') : 'draft',
    supplier: 'CJ',
    supplierId: pid,
    externalId: single ? priced[0]?.vid ?? null : null,
    stock: single ? (priced[0]?.stock ?? null) : null,
    variants: single ? [] : priced.map((v) => ({
      id: v.vid,
      name: v.name,
      ...(samePrice ? {} : { price: v.price }),
      externalId: v.vid,
      stock: v.stock,
      ...(v.image ? { image: v.image } : {}),
    })),
    specs: p.weight ? [{ label: 'Weight', value: `${Math.round(p.weight)} g` }] : [],
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await db.collection('product_private').doc(ref.id).set({
    cost: base.costLocal,
    shippingCost: base.shippingLocal,
    costUsd: base.costUsd,
    shippingUsd: ship.usd,
    shippingMethod: ship.method,
    variantCostsUsd: Object.fromEntries(priced.map((v) => [v.vid, v.costUsd])),
    supplierCostNote: `CJ cost $${base.costUsd} + about $${ship.usd} shipping${ship.method ? ` (${ship.method})` : ''} to ${s.defaultCountryCode}, at ${s.fxRate} per dollar.`,
    importedAt: FieldValue.serverTimestamp(),
  });
  return { productId: ref.id, name: p.name, price: base.price, status: opts.publish ? 'active' : 'draft' };
}

/**
 * Copies CJ stock (and, if you turned it on, new prices) onto your CJ
 * products. Works through them a batch at a time, oldest first, so it fits in
 * one short server call; the daily job and the Sync button both use it.
 */
async function syncCJCatalogue(budgetMs = 8000) {
  const s = await getDropshipSettings();
  const stateRef = db.collection('settings').doc('dropship_sync');
  const state = (await stateRef.get()).data() || {};
  const started = Date.now();
  let q = db.collection('products').where('supplier', '==', 'CJ').orderBy(FieldPath.documentId()).limit(25);
  if (state.cursor) q = q.startAfter(state.cursor);
  const snap = await q.get();
  let checked = 0, updated = 0, soldOut = 0, costAlerts = 0;
  let last: string | null = null;
  const errors: string[] = [];

  for (const d of snap.docs) {
    if (Date.now() - started > budgetMs) break;
    last = d.id;
    const prod = d.data();
    if (!prod.supplierId) continue;
    checked++;
    try {
      const fresh = await cj.product(prod.supplierId);
      const byVid = new Map<string, (typeof fresh.variants)[number]>(fresh.variants.map((v) => [v.vid, v]));
      const privRef = db.collection('product_private').doc(d.id);
      const priv = (await privRef.get()).data() || {};
      const update: Record<string, any> = {};
      const privUpdate: Record<string, any> = { lastCjSync: FieldValue.serverTimestamp() };
      const shipUsd = Number(priv.shippingUsd) || 0;
      let anyStock = false;

      if (Array.isArray(prod.variants) && prod.variants.length > 0) {
        const variants = prod.variants.map((v: any) => {
          const c = v.externalId ? byVid.get(String(v.externalId)) : null;
          if (!c) return v.externalId ? { ...v, stock: s.syncStock ? 0 : v.stock } : v;
          const next: any = { ...v };
          if (s.syncStock && typeof c.stock === 'number') next.stock = c.stock;
          if (s.syncPrices && v.price != null) next.price = priceFromCost(c.costUsd, shipUsd, s).price;
          if ((next.stock ?? 1) > 0) anyStock = true;
          return next;
        });
        if (JSON.stringify(variants) !== JSON.stringify(prod.variants)) update.variants = variants;
      } else if (prod.externalId) {
        const c = byVid.get(String(prod.externalId));
        const stock = c ? c.stock : 0;
        if (s.syncStock && typeof stock === 'number' && stock !== prod.stock) update.stock = stock;
        anyStock = (stock ?? 1) > 0;
      } else {
        anyStock = true;
      }

      // Cost: the cheapest linked option.
      const linked = fresh.variants.filter((v) => (prod.variants || []).some((x: any) => String(x.externalId) === v.vid) || String(prod.externalId) === v.vid);
      const costUsd = linked.length ? Math.min(...linked.map((v) => v.costUsd)) : fresh.costUsd;
      if (costUsd && priv.costUsd && Math.abs(costUsd - priv.costUsd) / priv.costUsd > 0.05) {
        privUpdate.costChangedFromUsd = priv.costUsd;
        costAlerts++;
      }
      if (costUsd) {
        privUpdate.costUsd = costUsd;
        privUpdate.cost = Math.round(costUsd * s.fxRate * 100) / 100;
      }
      if (s.syncPrices && costUsd) {
        const { price, mrp } = priceFromCost(costUsd, shipUsd, s);
        if (price !== prod.price) { update.price = price; if (mrp) update.mrp = mrp; }
      }

      // Sold out at CJ: hide it; bring it back when CJ restocks.
      if (s.syncStock) {
        if (!anyStock && prod.status === 'active') { update.status = 'out_of_stock'; update.autoSoldOut = true; soldOut++; }
        if (anyStock && prod.status === 'out_of_stock' && prod.autoSoldOut) { update.status = 'active'; update.autoSoldOut = false; }
      }
      if (Object.keys(update).length) {
        update.updatedAt = FieldValue.serverTimestamp();
        await d.ref.update(update);
        updated++;
      }
      await privRef.set(privUpdate, { merge: true });
    } catch (e: any) {
      errors.push(`${prod.name || d.id}: ${errorMessage(e)}`);
      if (e instanceof CJError && (e.code === 'NOT_CONNECTED' || e.status === 429)) break;
    }
  }

  const finishedRound = snap.docs.length < 25 && last === snap.docs[snap.docs.length - 1]?.id;
  const result = { checked, updated, soldOut, costAlerts, errors: errors.slice(0, 5), done: finishedRound || snap.empty };
  await stateRef.set({
    cursor: result.done ? null : last,
    lastRunAt: FieldValue.serverTimestamp(),
    lastResult: result,
  }, { merge: true });
  return result;
}

/** Sends money back through the provider the customer paid with. Returns the provider's refund id. */
async function refundPayment(orderId: string, order: any, amount: number, reason: string, attempt: number): Promise<string> {
  if (order.paymentProvider === 'razorpay') {
    const res = await razorpay().post(`/payments/${encodeURIComponent(order.paymentId)}/refund`, {
      amount: Math.round(amount * 100),
      speed: 'normal',
      notes: { order: orderId, reason: reason.slice(0, 200) },
    });
    return res.data.id;
  }
  if (order.paymentProvider === 'paypal') {
    const token = await getPayPalAccessToken();
    const res = await axios.post(`${PAYPAL_API}/v2/payments/captures/${encodeURIComponent(order.paymentId)}/refund`, {
      amount: { value: amount.toFixed(2), currency_code: order.currency },
      ...(reason ? { note_to_payer: reason.slice(0, 255) } : {}),
    }, {
      // Same id for the same refund attempt, so a double click can't refund twice.
      headers: { Authorization: `Bearer ${token}`, 'PayPal-Request-Id': `refund-${orderId}-${attempt}` },
    });
    return res.data.id;
  }
  throw Object.assign(new Error('Cash on delivery orders are refunded by you directly. Mark the order cancelled instead.'), { status: 400 });
}

/**
 * Everything that happens once an order is confirmed: emails, stock, and
 * sending the order to CJ when every item is linked to a CJ variant.
 */
async function afterOrderPlaced(orderId: string, order: any, { sendToSupplier }: { sendToSupplier: boolean }) {
  const orderRef = db.collection('orders').doc(orderId);
  await Promise.all([emailOrderStatus(orderId, order, order.status), emailStoreOwnerNewOrder(orderId, order)]);

  // Reduce stock where the product or option tracks it.
  await Promise.all((order.items || []).map((item: any) => adjustStock(item, -item.quantity)))
    .catch((e) => console.error('Stock update failed', e));

  // Online payments go to CJ by themselves; cash on delivery only if you allow it.
  try {
    const settings = await getDropshipSettings();
    const allowed = settings.autoSend && (sendToSupplier || settings.autoSendCod);
    if (!allowed || !(order.items || []).some((i: any) => i.externalId)) return;
    await sendOrderToCJ(orderId);
  } catch (e) {
    console.error('CJ fulfilment failed; the order stays for you to send from the Studio', errorMessage(e));
  }
}

/**
 * Moves an order from PENDING to PAID exactly once, even if the browser and a
 * payment webhook both report the same payment. Returns true if this call did it.
 */
async function markOrderPaid(orderId: string, payment: { paymentId: string; paymentMethod?: string }) {
  const ref = db.collection('orders').doc(orderId);
  let order: any = null;
  const changed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data();
    if (!snap.exists || !data || data.status !== 'PENDING') return false;
    tx.update(ref, {
      status: 'PAID',
      paymentId: payment.paymentId,
      ...(payment.paymentMethod ? { paymentMethod: payment.paymentMethod } : {}),
      paidAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    order = data;
    return true;
  });
  if (changed) await afterOrderPlaced(orderId, { ...order, status: 'PAID' }, { sendToSupplier: true });
  return changed;
}

/** Checks a Razorpay payment against our order and captures it if needed. */
async function confirmRazorpayPayment(orderId: string, paymentId: string) {
  const orderSnap = await db.collection('orders').doc(orderId).get();
  const order = orderSnap.data();
  if (!orderSnap.exists || !order || order.paymentProvider !== 'razorpay') return { ok: false as const, error: 'Order not found.' };

  let payment = (await razorpay().get(`/payments/${encodeURIComponent(paymentId)}`)).data;
  if (payment.order_id !== orderId || Number(payment.amount) !== Number(order.amountPaise) || payment.currency !== 'INR') {
    return { ok: false as const, error: 'The payment does not match this order.' };
  }
  if (payment.status === 'authorized') {
    payment = (await razorpay().post(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount: payment.amount, currency: 'INR' })).data;
  }
  if (payment.status !== 'captured') return { ok: false as const, error: 'Your payment is not complete yet.' };

  await markOrderPaid(orderId, { paymentId: payment.id, paymentMethod: payment.method });
  return { ok: true as const };
}

export function createApp() {
  const app = express();
  // The raw body is kept so payment webhooks can check their signature.
  app.use(express.json({ limit: '1mb', verify: (req: any, _res, buf) => { req.rawBody = buf; } }));

  // Tells the storefront which services are configured, so it can show an
  // honest message instead of a broken button. No secrets are returned.
  // Guest order tracking: order number + the email used at checkout.
  // Returns only what the tracking page shows, never the full address or payment details.
  const trackHits = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/track', async (req, res) => {
    const key = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'ip').split(',')[0].trim();
    const now = Date.now();
    const hit = trackHits.get(key);
    if (!hit || hit.resetAt < now) trackHits.set(key, { count: 1, resetAt: now + 10 * 60_000 });
    else if (++hit.count > 20) return res.status(429).json({ error: 'Too many tries. Please wait a few minutes and try again.' });

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim().slice(0, 128) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 200) : '';
    const notFound = () => res.status(404).json({ error: 'We could not find an order with that number and email. Check both against your confirmation email.' });
    if (!orderId || !email || !/^[a-zA-Z0-9_-]+$/.test(orderId)) return notFound();
    try {
      const snap = await db.collection('orders').doc(orderId).get();
      const o = snap.data();
      // Same answer whether the order is missing or the email is wrong, so numbers cannot be guessed.
      if (!snap.exists || !o || String(o.buyerEmail || '').toLowerCase() !== email || o.status === 'PENDING') return notFound();
      res.json({
        id: snap.id,
        status: o.status,
        total: o.total,
        currency: o.currency,
        createdAt: o.createdAt?.toMillis ? o.createdAt.toMillis() : null,
        trackingNumber: o.trackingNumber || null,
        carrier: o.carrier || null,
        city: o.shippingAddress?.city || null,
        items: (o.items || []).map((i: any) => ({ name: i.name, quantity: i.quantity, price: i.price, image: i.image || '' })),
      });
    } catch (error: any) {
      res.status(500).json({ error: 'Tracking is not available right now. Please try again shortly.' });
    }
  });

  app.get('/api/health', async (_req, res) => {
    const settings = await getPaymentSettings().catch(() => DEFAULT_PAYMENT_SETTINGS);
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        payments: paypalConfigured(),
        razorpay: razorpayConfigured(),
        cod: settings.codEnabled ? { limit: settings.codLimit, fee: settings.codFee } : null,
        paypalMode: process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox',
        ai: Boolean(process.env.GEMINI_API_KEY),
        firebaseAdmin: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT) || Boolean(process.env.GOOGLE_CLOUD_PROJECT),
        ownerEmail: Boolean(process.env.STORE_OWNER_EMAIL),
        siteUrl: Boolean(process.env.SITE_URL),
      },
    });
  });


  // ----------------------------------------------------------- ADMIN: STATUS
  // A real check of every service the store depends on, for the admin panel.
  // It returns yes/no answers and short notes only, never keys.
  app.get('/api/admin/status', requireAdmin, async (_req, res) => {
    const checks: { id: string; label: string; ok: boolean; pending?: boolean; note: string }[] = [];

    checks.push({
      id: 'firebaseAdmin',
      label: 'Server database access',
      ok: true,
      note: process.env.FIREBASE_SERVICE_ACCOUNT ? 'Connected with your service account.' : 'Connected with default credentials.',
    });

    if (!razorpayConfigured()) {
      checks.push({ id: 'razorpay', label: 'UPI, cards and net banking (Razorpay)', ok: false, note: 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel to take payments in rupees.' });
    } else {
      try {
        await razorpay().get('/orders', { params: { count: 1 } });
        const live = razorpayLive();
        checks.push({ id: 'razorpay', label: 'UPI, cards and net banking (Razorpay)', ok: live, note: live ? 'Live: real payments are taken.' : 'Test keys: only test payments work. Use your rzp_live_ keys to take real money.' });
      } catch {
        checks.push({ id: 'razorpay', label: 'UPI, cards and net banking (Razorpay)', ok: false, note: 'Razorpay rejected the keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' });
      }
    }
    checks.push({
      id: 'razorpayWebhook',
      label: 'Payment backup check (Razorpay webhook)',
      ok: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      note: process.env.RAZORPAY_WEBHOOK_SECRET ? 'On: payments are confirmed even if the customer closes the page.' : 'Add a webhook in Razorpay for /api/razorpay/webhook and put its secret in RAZORPAY_WEBHOOK_SECRET.',
    });
    const paymentSettings = await getPaymentSettings().catch(() => DEFAULT_PAYMENT_SETTINGS);
    checks.push({
      id: 'cod',
      label: 'Cash on delivery (optional)',
      ok: paymentSettings.codEnabled,
      note: paymentSettings.codEnabled ? `On for orders up to ${money(paymentSettings.codLimit, 'INR')}.` : 'Off. Turn it on below if you want to offer it.',
    });

    if (!paypalConfigured()) {
      checks.push({ id: 'paypal', label: 'PayPal payments (for customers abroad)', ok: false, note: 'Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in Vercel to sell in pounds or dollars.' });
    } else {
      try {
        await getPayPalAccessToken();
        const live = process.env.PAYPAL_MODE === 'live';
        checks.push({ id: 'paypal', label: 'PayPal payments (for customers abroad)', ok: live, note: live ? 'Live: real payments are taken.' : 'Sandbox: only test payments work. Set PAYPAL_MODE=live to take real money.' });
      } catch {
        checks.push({ id: 'paypal', label: 'PayPal payments (for customers abroad)', ok: false, note: `PayPal rejected the keys for ${process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox'} mode. Check that the keys and PAYPAL_MODE match.` });
      }
    }

    try {
      const products = await db.collection('products').where('status', '==', 'active').limit(1).get();
      checks.push({ id: 'products', label: 'Products in the shop', ok: !products.empty, note: products.empty ? 'No live products yet. Add some in Products.' : 'At least one product is live.' });
    } catch {
      checks.push({ id: 'products', label: 'Products in the shop', ok: false, note: 'Products could not be read.' });
    }

    try {
      const mail = await db.collection('mail').orderBy('createdAt', 'desc').limit(5).get();
      if (mail.empty) {
        // Nothing has been queued yet, so there is nothing to judge delivery by.
        checks.push({ id: 'email', label: 'Order emails', ok: false, pending: true, note: 'Not tested yet: no emails have been sent. If the Trigger Email from Firestore extension is installed, this turns green after the first order.' });
      } else {
        const states = mail.docs.map((d) => d.data().delivery?.state).filter(Boolean);
        const sent = states.some((s) => s === 'SUCCESS');
        const failed = states.find((s) => s === 'ERROR');
        checks.push({
          id: 'email',
          label: 'Order emails',
          ok: sent && !failed,
          note: sent && !failed ? 'Emails are being delivered.' : failed ? 'The last emails failed to send. Check the extension\'s SMTP settings.' : 'Emails are waiting. The Trigger Email extension does not seem to be installed.',
        });
      }
    } catch {
      checks.push({ id: 'email', label: 'Order emails', ok: false, note: 'Email status could not be read.' });
    }

    checks.push({ id: 'owner', label: 'New-order alerts to you', ok: Boolean(process.env.STORE_OWNER_EMAIL), note: process.env.STORE_OWNER_EMAIL ? 'On.' : 'Add STORE_OWNER_EMAIL in Vercel to get an email for each order.' });
    checks.push({ id: 'site', label: 'Store address in emails', ok: Boolean(process.env.SITE_URL), note: process.env.SITE_URL ? 'Tracking links in emails point to your store.' : 'Add SITE_URL in Vercel so emails include a tracking link.' });

    // A saved token can expire or be revoked, so ask CJ whether it still works.
    const conn = await cj.connection().catch(() => ({ connected: false }));
    if (!conn.connected) {
      checks.push({ id: 'cj', label: 'CJ Dropshipping (optional)', ok: false, note: 'Not connected. Only needed if CJ sends your products.' });
    } else {
      let note = 'Connected and working.';
      let works = false;
      try {
        const b = await cj.balance();
        works = true;
        note = `Connected. CJ balance: $${b.amountUsd.toFixed(2)}.`;
      } catch (e: any) {
        note = e?.status === 429 || e?.code === undefined ? 'CJ could not be reached to check. Try again in a minute.' : 'CJ rejected the saved key. Connect CJ again in Dropshipping.';
      }
      checks.push({ id: 'cj', label: 'CJ Dropshipping (optional)', ok: works, note });
    }
    checks.push({ id: 'ai', label: 'AI writing (optional)', ok: Boolean(process.env.GEMINI_API_KEY), note: process.env.GEMINI_API_KEY ? 'On.' : 'Add GEMINI_API_KEY to use "Write with AI".' });

    res.json({ checks, checkedAt: new Date().toISOString() });
  });

  // ---------------------------------------------------------------- CHECKOUT
  // The price of every item is read from Firestore on the server, never from
  // the browser, so a customer can't change what they pay.

  // PayPal: for prices in pounds or dollars.
  app.post('/api/paypal/create-order', requireUser, async (req: AuthedRequest, res) => {
    try {
      if (!paypalConfigured()) return res.status(503).json({ error: 'Payments are not set up yet.' });
      const { items, shippingAddress } = req.body as { items: unknown; shippingAddress: ShippingAddress };
      if (!validShipping(shippingAddress)) return res.status(400).json({ error: 'Please complete your delivery address.' });

      const cart = await priceCart(items);
      if ('error' in cart) return res.status(cart.status).json({ error: cart.error });
      if (cart.currency === 'INR') return res.status(400).json({ error: 'Please pay for rupee prices by UPI, card or net banking.' });

      const value = cart.total.toFixed(2);
      const accessToken = await getPayPalAccessToken();
      const response = await axios.post(`${PAYPAL_API}/v2/checkout/orders`, {
        intent: 'CAPTURE',
        purchase_units: [{
          amount: {
            currency_code: cart.currency,
            value,
            breakdown: { item_total: { currency_code: cart.currency, value } },
          },
          items: cart.lines.map((l) => ({
            name: l.name.slice(0, 127),
            quantity: String(l.quantity),
            unit_amount: { currency_code: cart.currency, value: l.price.toFixed(2) },
          })),
        }],
      }, { headers: { Authorization: `Bearer ${accessToken}` } });

      await db.collection('orders').doc(response.data.id).set({
        buyerId: req.user!.uid,
        buyerEmail: req.user!.email || null,
        status: 'PENDING',
        paymentProvider: 'paypal',
        items: cart.lines,
        total: Number(value),
        currency: cart.currency,
        shippingAddress: cleanAddress(shippingAddress),
        createdAt: FieldValue.serverTimestamp(),
      });

      res.json({ id: response.data.id });
    } catch (error: any) {
      console.error('create-order failed', error.response?.data || error);
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  app.post('/api/paypal/capture-order', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { orderID } = req.body as { orderID: string };
      const orderRef = db.collection('orders').doc(String(orderID));
      const orderSnap = await orderRef.get();
      const order = orderSnap.data();
      if (!orderSnap.exists || !order || order.buyerId !== req.user!.uid) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (order.status !== 'PENDING') return res.json({ id: orderID, status: order.status });

      const accessToken = await getPayPalAccessToken();
      const response = await axios.post(`${PAYPAL_API}/v2/checkout/orders/${orderID}/capture`, {}, {
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      });

      const capture = response.data.purchase_units?.[0]?.payments?.captures?.[0];
      const paidAmount = Number(capture?.amount?.value);
      if (response.data.status !== 'COMPLETED' || paidAmount !== Number(order.total)) {
        await orderRef.update({ status: 'CANCELLED', paymentIssue: 'Capture incomplete or amount mismatch', updatedAt: FieldValue.serverTimestamp() });
        return res.status(402).json({ error: 'Payment could not be completed.' });
      }

      await markOrderPaid(String(orderID), { paymentId: capture?.id || response.data.id, paymentMethod: 'paypal' });
      res.json({ id: orderID, status: 'PAID' });
    } catch (error: any) {
      console.error('capture-order failed', error.response?.data || error);
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // Razorpay: UPI, cards, net banking and wallets, for prices in rupees.
  app.post('/api/razorpay/create-order', requireUser, async (req: AuthedRequest, res) => {
    try {
      if (!razorpayConfigured()) return res.status(503).json({ error: 'Online payment is not set up yet.' });
      const { items, shippingAddress } = req.body as { items: unknown; shippingAddress: ShippingAddress };
      if (!validShipping(shippingAddress)) return res.status(400).json({ error: 'Please complete your delivery address.' });

      const cart = await priceCart(items);
      if ('error' in cart) return res.status(cart.status).json({ error: cart.error });
      if (cart.currency !== 'INR') return res.status(400).json({ error: 'UPI and card payments here are for prices in rupees.' });

      const amountPaise = Math.round(cart.total * 100);
      const response = await razorpay().post('/orders', {
        amount: amountPaise,
        currency: 'INR',
        receipt: `ld_${Date.now()}`,
        notes: { buyerId: req.user!.uid },
      });

      await db.collection('orders').doc(response.data.id).set({
        buyerId: req.user!.uid,
        buyerEmail: req.user!.email || null,
        status: 'PENDING',
        paymentProvider: 'razorpay',
        items: cart.lines,
        total: cart.total,
        amountPaise,
        currency: 'INR',
        shippingAddress: cleanAddress(shippingAddress),
        createdAt: FieldValue.serverTimestamp(),
      });

      res.json({
        orderId: response.data.id,
        amount: amountPaise,
        currency: 'INR',
        keyId: process.env.RAZORPAY_KEY_ID,
        storeName: STORE_NAME,
      });
    } catch (error: any) {
      console.error('razorpay create-order failed', error.response?.data || error);
      res.status(500).json({ error: error?.response?.data?.error?.description || errorMessage(error) });
    }
  });

  // Called by the browser right after the Razorpay window reports success.
  app.post('/api/razorpay/verify', requireUser, async (req: AuthedRequest, res) => {
    try {
      const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
      if (![orderId, paymentId, signature].every((v) => typeof v === 'string' && v.length > 0 && v.length < 200)) {
        return res.status(400).json({ error: 'Payment details are missing.' });
      }
      const snap = await db.collection('orders').doc(orderId).get();
      const order = snap.data();
      if (!snap.exists || !order || order.buyerId !== req.user!.uid) return res.status(404).json({ error: 'Order not found.' });
      if (order.status !== 'PENDING') return res.json({ id: orderId, status: order.status });

      const expected = hmacHex(process.env.RAZORPAY_KEY_SECRET || '', `${orderId}|${paymentId}`);
      if (!sameHex(expected, signature)) return res.status(400).json({ error: 'We could not confirm this payment.' });

      const result = await confirmRazorpayPayment(orderId, paymentId);
      if (!result.ok) return res.status(402).json({ error: result.error });
      res.json({ id: orderId, status: 'PAID' });
    } catch (error: any) {
      console.error('razorpay verify failed', error.response?.data || error);
      res.status(500).json({ error: error?.response?.data?.error?.description || errorMessage(error) });
    }
  });

  // Razorpay calls this when a payment is captured, so an order is confirmed
  // even if the customer closed the page before the browser could report it.
  app.post('/api/razorpay/webhook', async (req: any, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ error: 'Webhook not set up.' });
    const signature = String(req.headers['x-razorpay-signature'] || '');
    if (!req.rawBody || !signature || !sameHex(hmacHex(secret, req.rawBody), signature)) {
      return res.status(400).json({ error: 'Invalid signature.' });
    }
    try {
      const event = req.body?.event;
      const payment = req.body?.payload?.payment?.entity;
      if ((event === 'payment.captured' || event === 'order.paid') && payment?.order_id && payment?.id) {
        await confirmRazorpayPayment(String(payment.order_id), String(payment.id));
      }
      res.json({ received: true });
    } catch (error: any) {
      console.error('razorpay webhook failed', error.response?.data || error);
      // A non-2xx answer makes Razorpay try again later.
      res.status(500).json({ error: 'Could not process the event.' });
    }
  });

  // Cash on delivery: rupee orders to an Indian address, within the limit the
  // admin sets. Nothing is charged online; the courier collects the money.
  app.post('/api/orders/cod', requireUser, async (req: AuthedRequest, res) => {
    try {
      const settings = await getPaymentSettings();
      if (!settings.codEnabled) return res.status(403).json({ error: 'Cash on delivery is not available right now.' });

      const { items, shippingAddress } = req.body as { items: unknown; shippingAddress: ShippingAddress };
      if (!validShipping(shippingAddress)) return res.status(400).json({ error: 'Please complete your delivery address.' });
      if (!isIndia(shippingAddress.country)) return res.status(400).json({ error: 'Cash on delivery is only for addresses in India.' });
      if (!validPincode(shippingAddress.postcode)) return res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
      if (!validIndianMobile(shippingAddress.phone)) return res.status(400).json({ error: 'Please enter a 10-digit mobile number so the courier can reach you.' });

      const cart = await priceCart(items);
      if ('error' in cart) return res.status(cart.status).json({ error: cart.error });
      if (cart.currency !== 'INR') return res.status(400).json({ error: 'Cash on delivery is only for prices in rupees.' });

      const total = Math.round((cart.total + settings.codFee) * 100) / 100;
      if (total > settings.codLimit) {
        return res.status(400).json({ error: `Cash on delivery is available on orders up to ${money(settings.codLimit, 'INR')}. Please pay online for this order.` });
      }

      // Limit unpaid orders per customer to keep fake orders down.
      const mine = await db.collection('orders').where('buyerId', '==', req.user!.uid).limit(100).get();
      const openCod = mine.docs.filter((d) => {
        const o = d.data();
        return o.paymentProvider === 'cod' && ['CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(o.status);
      }).length;
      if (openCod >= 2) {
        return res.status(409).json({ error: 'You already have 2 cash on delivery orders on the way. Please pay online for this one.' });
      }

      const ref = db.collection('orders').doc();
      const order = {
        buyerId: req.user!.uid,
        buyerEmail: req.user!.email || null,
        status: 'CONFIRMED',
        paymentProvider: 'cod',
        paymentStatus: 'due',
        items: cart.lines,
        subtotal: cart.total,
        codFee: settings.codFee,
        total,
        currency: 'INR',
        shippingAddress: cleanAddress(shippingAddress),
        createdAt: FieldValue.serverTimestamp(),
      };
      await ref.set(order);
      // COD orders are not sent to CJ automatically: check them first.
      await afterOrderPlaced(ref.id, order, { sendToSupplier: false });
      res.json({ id: ref.id, status: 'CONFIRMED' });
    } catch (error: any) {
      console.error('cod order failed', error);
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // ------------------------------------------------------- ADMIN: SETTINGS
  app.get('/api/admin/settings/payments', requireAdmin, async (_req, res) => {
    try {
      res.json(await getPaymentSettings());
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  app.post('/api/admin/settings/payments', requireAdmin, async (req, res) => {
    try {
      const codEnabled = req.body?.codEnabled === true;
      const codLimit = Math.round(Number(req.body?.codLimit));
      const codFee = Math.round(Number(req.body?.codFee));
      if (!Number.isFinite(codLimit) || codLimit < 100 || codLimit > 200000) return res.status(400).json({ error: 'Set a cash on delivery limit between ₹100 and ₹2,00,000.' });
      if (!Number.isFinite(codFee) || codFee < 0 || codFee > 1000) return res.status(400).json({ error: 'The cash on delivery fee must be between ₹0 and ₹1,000.' });
      await db.collection('settings').doc('payments').set({ codEnabled, codLimit, codFee, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      res.json({ codEnabled, codLimit, codFee });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // ------------------------------------------------------------ ADMIN: ORDERS
  app.get('/api/orders', requireAdmin, async (_req, res) => {
    try {
      const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').limit(200).get();
      res.json(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  app.post('/api/orders/sync-tracking', requireAdmin, async (req, res) => {
    try {
      const orderId = String(req.body.orderId || '');
      if (!orderId) return res.status(400).json({ error: 'Order ID required.' });
      const r = await syncCJOrder(orderId);
      if (r.trackingNumber) return res.json({ success: true, tracking: r.trackingNumber, cjStatus: r.cjStatus });
      res.json({ success: false, cjStatus: r.cjStatus, message: 'CJ has not dispatched it yet.' });
    } catch (error: any) {
      res.status(error.status && error.status < 500 ? error.status : 502).json({ error: errorMessage(error) });
    }
  });

  // Daily job (see vercel.json "crons"): tracking for orders at CJ, then CJ stock and costs.
  // Vercel sends "Authorization: Bearer <CRON_SECRET>"; nothing else may call it.
  app.get('/api/cron/sync-tracking', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });
    try {
      const conn = await cj.connection();
      if (!conn.connected) return res.json({ checked: 0, shipped: 0, note: 'CJ is not connected.' });
      const started = Date.now();
      const snap = await db.collection('orders').where('status', 'in', ['PROCESSING', 'SHIPPED']).limit(100).get();
      let checked = 0;
      let shipped = 0;
      let delivered = 0;
      for (const d of snap.docs) {
        const o = d.data();
        if (!(o.fulfilment?.cjOrderId || o.supplierOrderId)) continue;
        if (Date.now() - started > 20000) break;
        checked++;
        try {
          const r = await syncCJOrder(d.id);
          if (r.changed === 'SHIPPED') shipped++;
          if (r.changed === 'COMPLETED') delivered++;
        } catch (e) {
          console.error('Tracking check failed for', d.id, errorMessage(e));
        }
      }
      const catalogue = await syncCJCatalogue(Math.max(3000, 25000 - (Date.now() - started))).catch((e) => ({ error: errorMessage(e) }));
      res.json({ checked, shipped, delivered, catalogue });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // Refund all or part of a paid order through Razorpay or PayPal.
  app.post('/api/orders/:id/refund', requireAdmin, async (req, res) => {
    try {
      const ref = db.collection('orders').doc(String(req.params.id));
      const snap = await ref.get();
      const order = snap.data();
      if (!snap.exists || !order) return res.status(404).json({ error: 'Order not found.' });
      if (order.paymentProvider === 'cod') {
        return res.status(400).json({ error: 'Cash on delivery orders are refunded by you directly. Mark the order cancelled instead.' });
      }
      if (!order.paymentId || !order.paidAt) {
        return res.status(409).json({ error: 'This order was never paid online, so there is nothing to refund.' });
      }
      const total = Number(order.total) || 0;
      const already = Number(order.refundedAmount) || 0;
      const remaining = Math.round((total - already) * 100) / 100;
      if (remaining <= 0) return res.status(409).json({ error: 'This order has already been refunded in full.' });
      const amount = req.body.amount == null || req.body.amount === '' ? remaining : Math.round(Number(req.body.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
        return res.status(400).json({ error: `Enter an amount above 0 and no more than ${money(remaining, order.currency)}.` });
      }
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      const attempt = Array.isArray(order.refunds) ? order.refunds.length + 1 : 1;

      // Only one refund at a time per order, so a double click can't refund twice.
      const locked = await db.runTransaction(async (tx) => {
        const fresh = (await tx.get(ref)).data();
        const since = Number(fresh?.refundLockAt) || 0;
        if (Date.now() - since < 60_000) return false;
        if ((Number(fresh?.refundedAmount) || 0) !== already) return false;
        tx.update(ref, { refundLockAt: Date.now() });
        return true;
      });
      if (!locked) return res.status(409).json({ error: 'A refund for this order is already going through. Refresh in a minute.' });

      let refundId: string;
      try {
        refundId = await refundPayment(snap.id, order, amount, reason, attempt);
      } catch (error) {
        await ref.update({ refundLockAt: FieldValue.delete() }).catch(() => undefined);
        throw error;
      }

      const full = Math.round((already + amount) * 100) / 100 >= total;
      const restock = req.body.restock === true && full && !order.stockRestored;
      await ref.update({
        refunds: FieldValue.arrayUnion({ id: refundId, amount, reason: reason || null, at: new Date().toISOString() }),
        refundedAmount: Math.round((already + amount) * 100) / 100,
        ...(full ? { status: 'REFUNDED' } : {}),
        ...(restock ? { stockRestored: true } : {}),
        refundLockAt: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (restock) await restoreStock(order).catch((e) => console.error('Stock restore failed', e));
      await emailOrderStatus(snap.id, { ...order, total: amount }, 'REFUNDED');
      res.json({ success: true, refundId, refunded: amount, full });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: errorMessage(error) });
    }
  });

  // Store team updates an order by hand (for products you send yourself).
  app.post('/api/orders/:id/status', requireAdmin, async (req, res) => {
    try {
      const allowed = ['PROCESSING', 'SHIPPED', 'COMPLETED', 'CANCELLED'];
      const status = String(req.body.status || '');
      if (!allowed.includes(status)) return res.status(400).json({ error: 'Choose a valid status.' });
      const trackingNumber = typeof req.body.trackingNumber === 'string' ? req.body.trackingNumber.trim().slice(0, 100) : '';
      const carrier = typeof req.body.carrier === 'string' ? req.body.carrier.trim().slice(0, 60) : '';
      const notify = req.body.notify !== false;

      const ref = db.collection('orders').doc(String(req.params.id));
      const snap = await ref.get();
      const order = snap.data();
      if (!snap.exists || !order) return res.status(404).json({ error: 'Order not found.' });
      if (order.status === 'PENDING') return res.status(409).json({ error: 'This order was never paid.' });
      if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
        return res.status(409).json({ error: `This order is ${order.status === 'REFUNDED' ? 'refunded' : 'cancelled'} and can no longer be changed.` });
      }

      const update: Record<string, any> = { status, updatedAt: FieldValue.serverTimestamp() };
      if (status === 'COMPLETED' && order.paymentProvider === 'cod') update.paymentStatus = 'collected';
      if (trackingNumber) update.trackingNumber = trackingNumber;
      if (carrier) update.carrier = carrier;

      // Cancel at most once, so two clicks can't put the stock back twice.
      if (status === 'CANCELLED') {
        const result = await db.runTransaction(async (tx) => {
          const fresh = (await tx.get(ref)).data();
          if (fresh?.status === 'CANCELLED' || fresh?.status === 'REFUNDED') return 'done';
          tx.update(ref, { ...update, stockRestored: true });
          return fresh?.stockRestored ? 'cancelled' : 'restock';
        });
        if (result === 'done') return res.status(409).json({ error: 'This order is already cancelled or refunded.' });
        if (result === 'restock') await restoreStock(order).catch((e) => console.error('Stock restore failed', e));
      } else {
        await ref.update(update);
      }

      if (notify && order.status !== status) {
        await emailOrderStatus(snap.id, { ...order, ...update }, status);
      }
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // ------------------------------------------------------ ADMIN: STUDIO
  // Gives the owner account an "admin" flag on its sign-in token, so Firebase
  // Storage lets it upload product photos. Called each time the Studio opens.
  app.post('/api/admin/claims', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const user = await getAuth().getUser(req.user!.uid);
      const updated = user.customClaims?.admin !== true;
      if (updated) await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims || {}), admin: true });
      res.json({ success: true, refreshToken: updated });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // -------------------------------------------------------- ADMIN: SUPPLIERS
  const fail = (res: Response, error: any) =>
    res.status(error?.status && error.status >= 400 && error.status < 600 ? error.status : 502).json({ error: errorMessage(error), ...(error?.productId ? { productId: error.productId } : {}) });

  app.post('/api/supplier/cj/auth', requireAdmin, async (req, res) => {
    try {
      const apiKey = String(req.body.apiKey || '').trim();
      if (!apiKey) return res.status(400).json({ error: 'Paste your CJ API key.' });
      await cj.connect(apiKey);
      res.json({ success: true });
    } catch (error: any) {
      fail(res, error);
    }
  });

  // Variants of one CJ product, used by "Import from CJ" in the product editor.
  app.post('/api/supplier/cj/product', requireAdmin, async (req, res) => {
    try {
      const pid = parsePid(String(req.body.pid || ''));
      if (!pid) return res.status(400).json({ error: 'Paste a CJ product link or ID.' });
      const p = await cj.product(pid);
      res.json({
        pid: p.pid,
        name: p.name,
        description: p.description,
        images: p.images.slice(0, 8),
        variants: p.variants.map((v) => ({ vid: v.vid, name: v.name, cost: v.costUsd, stock: v.stock })),
      });
    } catch (error: any) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------ ADMIN: DROPSHIPPING
  app.get('/api/dropship/status', requireAdmin, async (_req, res) => {
    try {
      const [connection, settings, syncState] = await Promise.all([
        cj.connection(),
        getDropshipSettings(),
        db.collection('settings').doc('dropship_sync').get().then((d) => d.data() || {}),
      ]);
      let balanceUsd: number | null = null;
      let balanceError: string | null = null;
      if (connection.connected) {
        try { balanceUsd = (await cj.balance()).amountUsd; } catch (e) { balanceError = errorMessage(e); }
      }
      const cjProducts = await db.collection('products').where('supplier', '==', 'CJ').count().get().then((c) => c.data().count).catch(() => null);
      res.json({
        connection,
        balanceUsd,
        balanceError,
        settings,
        cjProducts,
        lastSync: syncState.lastRunAt?.toDate?.().toISOString?.() || null,
        lastSyncResult: syncState.lastResult || null,
      });
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/settings', requireAdmin, async (req, res) => {
    try {
      const settings = cleanSettings({ ...(await getDropshipSettings()), ...(req.body || {}) });
      await db.collection('settings').doc('dropship').set({ ...settings, updatedAt: FieldValue.serverTimestamp() });
      res.json({ settings });
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/search', requireAdmin, async (req, res) => {
    try {
      const query = String(req.body.query || '').trim().slice(0, 100);
      if (!query) return res.status(400).json({ error: 'Type what you are looking for.' });
      const page = Math.max(1, Math.min(100, Math.floor(Number(req.body.page) || 1)));
      const [result, settings] = await Promise.all([cj.search(query, page, 24), getDropshipSettings()]);
      // Which of these are already in the shop.
      const pids = result.products.map((p) => p.pid);
      const imported = new Map<string, string>();
      for (let i = 0; i < pids.length; i += 30) {
        const snap = await db.collection('products').where('supplierId', 'in', pids.slice(i, i + 30)).get();
        snap.docs.forEach((d) => imported.set(d.data().supplierId, d.id));
      }
      res.json({
        total: result.total,
        page,
        products: result.products.map((p) => ({
          ...p,
          // Before shipping; the import adds the shipping estimate.
          estimatedPrice: p.costUsd != null ? priceFromCost(p.costUsd, 0, settings).price : null,
          productId: imported.get(p.pid) || null,
        })),
      });
    } catch (error: any) {
      fail(res, error);
    }
  });

  // What a CJ product would look like in your shop, before you import it.
  app.post('/api/dropship/preview', requireAdmin, async (req, res) => {
    try {
      const pid = parsePid(String(req.body.link || req.body.pid || ''));
      if (!pid) return res.status(400).json({ error: 'Paste a CJ product link or ID.' });
      const settings = await getDropshipSettings();
      const { p, ship, priced, base } = await buildImport(pid, settings);
      const existing = await db.collection('products').where('supplierId', '==', p.pid).limit(1).get();
      res.json({
        pid: p.pid,
        name: p.name,
        images: p.images,
        description: p.description.slice(0, 600),
        category: p.category,
        shipping: { usd: ship.usd, method: ship.method, to: settings.defaultCountryCode },
        price: base.price,
        mrp: base.mrp,
        costLocal: base.costLocal,
        shippingLocal: base.shippingLocal,
        currency: settings.currency,
        variants: priced.map((v) => ({ vid: v.vid, name: v.name, costUsd: v.costUsd, price: v.price, stock: v.stock })),
        productId: existing.empty ? null : existing.docs[0].id,
      });
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/import', requireAdmin, async (req, res) => {
    try {
      const pid = parsePid(String(req.body.link || req.body.pid || ''));
      if (!pid) return res.status(400).json({ error: 'Paste a CJ product link or ID.' });
      const category = typeof req.body.category === 'string' ? req.body.category.trim() : '';
      const result = await importCJProduct(pid, await getDropshipSettings(), { publish: req.body.publish === true, category });
      res.json(result);
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/sync', requireAdmin, async (_req, res) => {
    try {
      res.json(await syncCJCatalogue(8000));
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/orders/:id/quote', requireAdmin, async (req, res) => {
    try {
      const order = (await db.collection('orders').doc(req.params.id).get()).data();
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      const lines = (order.items || []).filter((i: any) => i.externalId).map((i: any) => ({ vid: String(i.externalId), quantity: Number(i.quantity) || 1 }));
      if (!lines.length) return res.status(400).json({ error: 'None of the items in this order come from CJ.' });
      const cc = countryCode(order.shippingAddress?.country || '');
      if (!cc) return res.status(400).json({ error: `CJ needs a country it recognises; this address says "${order.shippingAddress?.country || ''}".` });
      const settings = await getDropshipSettings();
      res.json({ options: await cj.freight(lines, cc, settings.fromCountryCode), preferred: settings.preferredLogistic });
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/orders/:id/send', requireAdmin, async (req, res) => {
    try {
      const logisticName = typeof req.body.logisticName === 'string' ? req.body.logisticName.trim().slice(0, 80) : '';
      res.json(await sendOrderToCJ(req.params.id, { logisticName: logisticName || undefined, pay: req.body.pay === true }));
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/orders/:id/pay', requireAdmin, async (req, res) => {
    try {
      res.json(await payCJOrder(req.params.id));
    } catch (error: any) {
      fail(res, error);
    }
  });

  app.post('/api/dropship/orders/:id/refresh', requireAdmin, async (req, res) => {
    try {
      res.json(await syncCJOrder(req.params.id));
    } catch (error: any) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------------------- AI

  app.post('/api/ai/generate-description', requireAdmin, async (req, res) => {
    try {
      const { productName, targetMarket = 'UK' } = req.body;
      const ai = getGemini();
      if (!ai) return res.status(503).json({ error: 'AI is not set up yet.' });
      const model = ai.getGenerativeModel({ model: GEMINI_MODEL });
      const prompt = `Write a refined, honest product description for '${productName}' for the ${targetMarket} market in ${targetMarket === 'UK' ? 'British' : 'American'} English. Focus on materials, use and quality. Do not invent certifications, origins or specifications.`;
      const result = await model.generateContent(prompt);
      res.json({ description: result.response.text() });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  app.post('/api/engine/localize', requireAdmin, async (req, res) => {
    try {
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI is not set up yet.' });
      res.json(await engine.localizeProduct(req.body.rawData, req.body.targetMarket));
    } catch (error: any) { res.status(500).json({ error: errorMessage(error) }); }
  });

  app.post('/api/engine/ad-gen', requireAdmin, async (req, res) => {
    try {
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI is not set up yet.' });
      res.json({ script: await engine.generatePredictiveAdStrategy(req.body.condition, req.body.city) });
    } catch (error: any) { res.status(500).json({ error: errorMessage(error) }); }
  });

  // Customer help: only looks up an order that belongs to the signed-in customer.
  app.post('/api/engine/chat', requireUser, async (req: AuthedRequest, res) => {
    try {
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI is not set up yet.' });
      let orderId: string | undefined;
      if (req.body.orderId) {
        const snap = await db.collection('orders').doc(String(req.body.orderId)).get();
        if (snap.exists && snap.data()?.buyerId === req.user!.uid) orderId = snap.id;
      }
      res.json({ reply: await engine.resolveCustomerQuery(String(req.body.message || ''), orderId) });
    } catch (error: any) { res.status(500).json({ error: errorMessage(error) }); }
  });

  app.post('/api/engine/recommendations', async (req, res) => {
    try {
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI is not set up yet.' });
      // Use the live catalog from the database, never one sent by the browser,
      // and cap what goes to the AI so the endpoint can't run up the bill.
      const history = (Array.isArray(req.body.browsingHistory) ? req.body.browsingHistory : [])
        .filter((id: unknown): id is string => typeof id === 'string').map((id: string) => id.slice(0, 100)).slice(0, 20);
      if (history.length === 0) return res.json({ productIds: [], reasoning: '' });
      const snap = await db.collection('products').where('status', '==', 'active').limit(60).get();
      const catalog = snap.docs.map((d) => {
        const p = d.data();
        return { id: d.id, name: String(p.name || ''), category: String(p.category || ''), description: String(p.description || '').slice(0, 200) };
      });
      const result: any = await engine.getRecommendations(history, catalog);
      const known = new Set(catalog.map((p) => p.id));
      res.json({
        productIds: (Array.isArray(result?.productIds) ? result.productIds : []).filter((id: unknown) => typeof id === 'string' && known.has(id)).slice(0, 3),
        reasoning: typeof result?.reasoning === 'string' ? result.reasoning.slice(0, 400) : '',
      });
    } catch (error: any) { res.status(500).json({ error: errorMessage(error) }); }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  return app;
}
