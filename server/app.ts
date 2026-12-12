import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { StoreIntelligenceEngine } from '../src/StoreIntelligenceEngine';

/**
 * Firebase Admin.
 * On Google Cloud the default credentials are picked up automatically.
 * Anywhere else (Vercel, a VPS, your laptop) set FIREBASE_SERVICE_ACCOUNT
 * to the JSON of a service account key from the Firebase console.
 */
function initFirebaseAdmin() {
  if (admin.apps.length) return;
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(serviceAccount)),
      projectId: firebaseConfig.projectId,
    });
  } else {
    admin.initializeApp({ projectId: firebaseConfig.projectId });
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
  user?: admin.auth.DecodedIdToken;
}

async function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in first.' });
  try {
    req.user = await admin.auth().verifyIdToken(token);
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
      },
    });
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
        if (!snap.exists || !product || product.status === 'out_of_stock') {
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
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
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
        await orderRef.update({ status: 'CANCELLED', paymentIssue: 'Capture incomplete or amount mismatch', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        return res.status(402).json({ error: 'Payment could not be completed.' });
      }

      await orderRef.update({
        status: 'PAID',
        paymentId: capture?.id || response.data.id,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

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
              await orderRef.update({ status: 'PROCESSING', supplierOrderId: result.cjOrderId, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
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
              await orderRef.update({ status: 'PROCESSING', supplierOrderId: cjRes.data.data.orderId, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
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
        await db.collection('orders').doc(orderId).update({
          trackingNumber: response.data.data.trackingNumber,
          status: 'SHIPPED',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return res.json({ success: true, tracking: response.data.data.trackingNumber });
      }
      res.json({ success: false, message: 'Tracking not available yet' });
    } catch (error: any) {
      res.status(500).json({ error: errorMessage(error) });
    }
  });

  // -------------------------------------------------------- ADMIN: SUPPLIERS
  app.post('/api/supplier/cj/auth', requireAdmin, async (req, res) => {
    try {
      const token = await getCJAccessToken(req.body.apiKey);
      await db.collection('settings').doc('cj_config').set({ accessToken: token, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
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
