import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
// Modular imports work the same whether the server runs as ES modules (Vercel,
// tsx) or CommonJS (the esbuild bundle). `import * as admin` does not.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { StoreIntelligenceEngine } from '../src/StoreIntelligenceEngine';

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
const CJ_API_URL = 'https://developers.cjdropshipping.com/api2.0/v1';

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

const paypalConfigured = () => Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

async function getPayPalAccessToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const response = await axios.post(`${PAYPAL_API}/v1/oauth2/token`, 'grant_type=client_credentials', {
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return response.data.access_token as string;
}

async function getCJAccessToken(apiKey: string) {
  const response = await axios.post(`${CJ_API_URL}/authentication/getAccessToken`, { apiKey });
  if (response.data.success) return response.data.data.accessToken as string;
  throw new Error(response.data.message || 'Failed to fetch CJ access token');
}

async function getActiveCJToken(): Promise<string | undefined> {
  const doc = await db.collection('settings').doc('cj_config').get();
  return (doc.exists ? doc.data()?.accessToken : undefined) || process.env.CJ_ACCESS_TOKEN || undefined;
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
  postcode: string;
  country: string;
  phone?: string;
}

function validShipping(s: any): s is ShippingAddress {
  return s && ['name', 'street', 'city', 'postcode', 'country'].every((k) => typeof s[k] === 'string' && s[k].trim().length > 0);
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
    `Total: ${money(Number(order.total), order.currency)}`,
    trackUrl ? `Track your order: ${trackUrl}` : '',
  ];
}

const STATUS_EMAIL: Record<string, { subject: string; intro: string }> = {
  PAID: { subject: 'Thank you for your order', intro: 'We have received your payment and your order is confirmed.' },
  SHIPPED: { subject: 'Your order is on its way', intro: 'Good news: your order has been sent.' },
  COMPLETED: { subject: 'Your order has been delivered', intro: 'Your order is marked as delivered. We hope you enjoy it.' },
  CANCELLED: { subject: 'Your order has been cancelled', intro: 'Your order has been cancelled. If you were charged, the refund goes back to your original payment method.' },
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
    'A new order has been paid.',
    ...orderSummaryLines(orderId, order),
    `Customer: ${order.buyerEmail || 'unknown'}`,
    `Deliver to: ${[a.name, a.street, a.city, a.postcode, a.country].filter(Boolean).join(', ')}`,
  ]);
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Tells the storefront which services are configured, so it can show an
  // honest message instead of a broken button. No secrets are returned.
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        payments: paypalConfigured(),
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

    if (!paypalConfigured()) {
      checks.push({ id: 'paypal', label: 'PayPal payments', ok: false, note: 'Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in Vercel.' });
    } else {
      try {
        await getPayPalAccessToken();
        const live = process.env.PAYPAL_MODE === 'live';
        checks.push({ id: 'paypal', label: 'PayPal payments', ok: live, note: live ? 'Live: real payments are taken.' : 'Sandbox: only test payments work. Set PAYPAL_MODE=live to take real money.' });
      } catch {
        checks.push({ id: 'paypal', label: 'PayPal payments', ok: false, note: `PayPal rejected the keys for ${process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox'} mode. Check that the keys and PAYPAL_MODE match.` });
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
    const cj = await getActiveCJToken().catch(() => undefined);
    if (!cj) {
      checks.push({ id: 'cj', label: 'CJ Dropshipping (optional)', ok: false, note: 'Not connected. Only needed if CJ sends your products.' });
    } else {
      let cjWorks: boolean | undefined;
      try {
        const r = await axios.get(`${CJ_API_URL}/product/list?pageNum=1&pageSize=1`, { headers: { 'CJ-Access-Token': cj }, timeout: 8000 });
        cjWorks = r.data?.result === true || r.data?.success === true || r.data?.code === 200;
      } catch (error: any) {
        const status = error?.response?.status;
        cjWorks = status === 401 || status === 403 ? false : undefined;
      }
      checks.push({
        id: 'cj',
        label: 'CJ Dropshipping (optional)',
        ok: cjWorks === true,
        note: cjWorks === true ? 'Connected and working.' : cjWorks === false ? 'CJ rejected the saved token. Connect CJ again in Suppliers.' : 'A token is saved, but CJ could not be reached to check it. Try again in a minute.',
      });
    }
    checks.push({ id: 'ai', label: 'AI writing (optional)', ok: Boolean(process.env.GEMINI_API_KEY), note: process.env.GEMINI_API_KEY ? 'On.' : 'Add GEMINI_API_KEY to use "Write with AI".' });

    res.json({ checks, checkedAt: new Date().toISOString() });
  });

  // ---------------------------------------------------------------- CHECKOUT
  // The price of every item is read from Firestore on the server, never from
  // the browser, so a customer can't change what they pay.
  app.post('/api/paypal/create-order', requireUser, async (req: AuthedRequest, res) => {
    try {
      if (!paypalConfigured()) return res.status(503).json({ error: 'Payments are not set up yet.' });
      const { items, shippingAddress } = req.body as { items: { productId: string; quantity: number }[]; shippingAddress: ShippingAddress };

      if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Your bag is empty.' });
      if (!validShipping(shippingAddress)) return res.status(400).json({ error: 'Please complete your delivery address.' });

      const lines = [] as { productId: string; name: string; price: number; quantity: number; image: string; externalId: string | null }[];
      let currency: string | null = null;

      for (const item of items) {
        const quantity = Math.floor(Number(item.quantity));
        if (!item.productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
          return res.status(400).json({ error: 'Invalid quantity in your bag.' });
        }
        const snap = await db.collection('products').doc(String(item.productId)).get();
        const product = snap.data();
        if (!snap.exists || !product || product.status === 'out_of_stock' || product.status === 'draft') {
          return res.status(409).json({ error: `${product?.name || 'An item'} is no longer available.` });
        }
        if (typeof product.stock === 'number' && product.stock < quantity) {
          return res.status(409).json({ error: `Only ${product.stock} of ${product.name} left.` });
        }
        if (currency && product.currency !== currency) {
          return res.status(400).json({ error: 'Items in different currencies must be bought separately.' });
        }
        currency = product.currency;
        lines.push({
          productId: snap.id,
          name: product.name,
          price: Number(product.price),
          quantity,
          image: product.images?.[0] || '',
          externalId: product.externalId || null,
        });
      }

      const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
      const value = total.toFixed(2);
      const accessToken = await getPayPalAccessToken();

      const response = await axios.post(`${PAYPAL_API}/v2/checkout/orders`, {
        intent: 'CAPTURE',
        purchase_units: [{
          amount: {
            currency_code: currency,
            value,
            breakdown: { item_total: { currency_code: currency, value } },
          },
          items: lines.map((l) => ({
            name: l.name.slice(0, 127),
            quantity: String(l.quantity),
            unit_amount: { currency_code: currency, value: l.price.toFixed(2) },
          })),
        }],
      }, { headers: { Authorization: `Bearer ${accessToken}` } });

      await db.collection('orders').doc(response.data.id).set({
        buyerId: req.user!.uid,
        buyerEmail: req.user!.email || null,
        status: 'PENDING',
        items: lines,
        total: Number(value),
        currency,
        shippingAddress,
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

      await orderRef.update({
        status: 'PAID',
        paymentId: capture?.id || response.data.id,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const paidOrder = { ...order, status: 'PAID' };
      await Promise.all([emailOrderStatus(orderID, paidOrder, 'PAID'), emailStoreOwnerNewOrder(orderID, paidOrder)]);

      // Reduce stock where the product tracks it.
      await Promise.all(order.items.map(async (item: any) => {
        const ref = db.collection('products').doc(item.productId);
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          const stock = snap.data()?.stock;
          if (typeof stock === 'number') {
            const next = Math.max(0, stock - item.quantity);
            tx.update(ref, { stock: next, ...(next === 0 ? { status: 'out_of_stock' } : {}) });
          }
        });
      })).catch((e) => console.error('Stock update failed', e));

      // Send to CJ Dropshipping when every item is linked to a CJ variant and a CJ token exists.
      const cjToken = await getActiveCJToken();
      const engine = getIntelligenceEngine();
      const allLinked = order.items.every((i: any) => i.externalId);
      if (cjToken && allLinked) {
        const shipping = order.shippingAddress as ShippingAddress;
        const shippingInfo = { name: shipping.name, address: shipping.street, city: shipping.city, postcode: shipping.postcode, country: shipping.country, phone: shipping.phone || '' };
        try {
          if (engine) {
            const result: any = await engine.handleAutoFulfillment(String(orderID), order, shippingInfo, cjToken);
            if (result?.success) {
              await orderRef.update({ status: 'PROCESSING', supplierOrderId: result.cjOrderId, updatedAt: FieldValue.serverTimestamp() });
            }
          } else {
            const cjRes = await axios.post(`${CJ_API_URL}/order/create`, {
              orderNumber: orderID,
              shippingZip: shippingInfo.postcode,
              shippingName: shippingInfo.name,
              shippingAddress: shippingInfo.address,
              shippingCity: shippingInfo.city,
              shippingPhone: shippingInfo.phone,
              shippingCountry: shippingInfo.country,
              products: order.items.map((i: any) => ({ variantId: i.externalId, quantity: i.quantity })),
            }, { headers: { 'CJ-Access-Token': cjToken } });
            if (cjRes.data.success) {
              await orderRef.update({ status: 'PROCESSING', supplierOrderId: cjRes.data.data.orderId, updatedAt: FieldValue.serverTimestamp() });
            }
          }
        } catch (e) {
          console.error('CJ fulfilment failed; order stays PAID for manual handling', e);
        }
      }

      res.json({ id: orderID, status: 'PAID' });
    } catch (error: any) {
      console.error('capture-order failed', error.response?.data || error);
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
      const { orderId, supplierOrderId } = req.body;
      if (!supplierOrderId) return res.status(400).json({ error: 'Supplier order ID required' });
      const token = await getActiveCJToken();
      if (!token) return res.status(503).json({ error: 'CJ Dropshipping is not connected.' });
      const response = await axios.get(`${CJ_API_URL}/order/tail/query?orderId=${encodeURIComponent(supplierOrderId)}`, {
        headers: { 'CJ-Access-Token': token },
      });
      if (response.data.success && response.data.data?.trackingNumber) {
        const ref = db.collection('orders').doc(String(orderId));
        const before = (await ref.get()).data();
        await ref.update({
          trackingNumber: response.data.data.trackingNumber,
          status: 'SHIPPED',
          updatedAt: FieldValue.serverTimestamp(),
        });
        if (before && before.status !== 'SHIPPED') {
          await emailOrderStatus(String(orderId), { ...before, trackingNumber: response.data.data.trackingNumber }, 'SHIPPED');
        }
        return res.json({ success: true, tracking: response.data.data.trackingNumber });
      }
      res.json({ success: false, message: 'Tracking not available yet' });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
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

      const update: Record<string, any> = { status, updatedAt: FieldValue.serverTimestamp() };
      if (trackingNumber) update.trackingNumber = trackingNumber;
      if (carrier) update.carrier = carrier;
      await ref.update(update);

      if (notify && order.status !== status) {
        await emailOrderStatus(snap.id, { ...order, ...update }, status);
      }
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // -------------------------------------------------------- ADMIN: SUPPLIERS
  app.post('/api/supplier/cj/auth', requireAdmin, async (req, res) => {
    try {
      const token = await getCJAccessToken(req.body.apiKey);
      await db.collection('settings').doc('cj_config').set({ accessToken: token, updatedAt: FieldValue.serverTimestamp() });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error), success: false });
    }
  });

  app.post('/api/supplier/cj/search', requireAdmin, async (req, res) => {
    try {
      const token = await getActiveCJToken();
      if (!token) return res.status(503).json({ error: 'Connect CJ Dropshipping first.' });
      const response = await axios.get(`${CJ_API_URL}/product/list?productNameEn=${encodeURIComponent(req.body.query || '')}&pageSize=10`, {
        headers: { 'CJ-Access-Token': token },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // ------------------------------------------------------------------- AI
  // Variants of one CJ product, so the store team can link the right one.
  app.post('/api/supplier/cj/product', requireAdmin, async (req, res) => {
    try {
      const token = await getActiveCJToken();
      if (!token) return res.status(503).json({ error: 'Connect CJ Dropshipping first.' });
      const pid = String(req.body.pid || '');
      if (!pid) return res.status(400).json({ error: 'Product ID required.' });
      const response = await axios.get(`${CJ_API_URL}/product/query?pid=${encodeURIComponent(pid)}`, {
        headers: { 'CJ-Access-Token': token },
      });
      if (!response.data.success) return res.status(502).json({ error: response.data.message || 'CJ did not return this product.' });
      const p = response.data.data || {};
      res.json({
        pid: p.pid,
        name: p.productNameEn,
        description: p.description || '',
        images: (Array.isArray(p.productImageSet) ? p.productImageSet : [p.productImage]).filter(Boolean).slice(0, 8),
        variants: (p.variants || []).map((v: any) => ({ vid: v.vid, name: v.variantNameEn || v.variantKey || v.vid, cost: Number(v.variantSellPrice) || null })),
      });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  app.post('/api/ai/generate-description', requireAdmin, async (req, res) => {
    try {
      const { productName, targetMarket = 'UK' } = req.body;
      const ai = getGemini();
      if (!ai) return res.status(503).json({ error: 'AI is not set up yet.' });
      const model = ai.getGenerativeModel({ model: 'gemini-1.5-flash' });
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
      res.json(await engine.getRecommendations(req.body.browsingHistory, req.body.allProducts));
    } catch (error: any) { res.status(500).json({ error: errorMessage(error) }); }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  return app;
}
