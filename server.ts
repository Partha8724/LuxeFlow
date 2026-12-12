import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import Stripe from 'stripe';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import axios from 'axios';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import fs from 'fs';
import { requireAuth, requireRole, rateLimit, securityHeaders, cleanText, sendError, type AuthedRequest } from './server/security';
import { CATALOG, findProduct } from './src/data/catalog';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const MAX_QTY_PER_ITEM = 10;

/**
 * Price a cart on the server from the trusted catalog.
 * The browser only sends product IDs and quantities, never prices.
 */
function priceCart(rawItems: unknown) {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 25) {
    throw Object.assign(new Error('Your cart is empty or too large'), { status: 400 });
  }
  const lines = rawItems.map((raw: any) => {
    const product = findProduct(String(raw?.productId ?? ''));
    const quantity = Number(raw?.quantity);
    if (!product || product.status !== 'active') {
      throw Object.assign(new Error('An item in your cart is no longer available'), { status: 400 });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY_PER_ITEM) {
      throw Object.assign(new Error(`Quantity must be between 1 and ${MAX_QTY_PER_ITEM}`), { status: 400 });
    }
    return { product, quantity };
  });
  const currency = lines[0].product.currency;
  if (lines.some(l => l.product.currency !== currency)) {
    throw Object.assign(new Error('Mixed currencies in one order are not supported'), { status: 400 });
  }
  const totalMinor = lines.reduce((sum, l) => sum + Math.round(l.product.price * 100) * l.quantity, 0);
  return {
    currency,
    total: (totalMinor / 100).toFixed(2),
    items: lines.map(l => ({
      id: l.product.id,
      externalId: l.product.externalId || null,
      name: l.product.name,
      unitPrice: l.product.price,
      quantity: l.quantity,
      image: l.product.images[0] || null,
    })),
  };
}

/** Map PayPal's shipping block to the shape the fulfilment code expects. */
function shippingFromPayPal(capture: any) {
  const ship = capture?.purchase_units?.[0]?.shipping;
  if (!ship?.address) return null;
  const a = ship.address;
  return {
    name: ship.name?.full_name || '',
    address: [a.address_line_1, a.address_line_2].filter(Boolean).join(', '),
    city: a.admin_area_2 || '',
    province: a.admin_area_1 || '',
    postcode: a.postal_code || '',
    country: a.country_code === 'GB' ? 'United Kingdom' : a.country_code === 'US' ? 'United States' : (a.country_code || ''),
    countryCode: a.country_code || '',
    phone: '',
  };
}

// Initialize Firebase Admin
const firebaseConfig = JSON.parse(fs.readFileSync(path.resolve('./firebase-applet-config.json'), 'utf8'));
const adminApp = getApps()[0] ?? initializeApp({ projectId: firebaseConfig.projectId });
// Named databases need the modular getFirestore(app, id); the old namespaced call crashed on startup.
const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(adminApp, firebaseConfig.firestoreDatabaseId)
  : getFirestore(adminApp);

// PayPal & CJ Configuration
const PAYPAL_API = process.env.PAYPAL_MODE === 'live' 
  ? 'https://api-m.paypal.com' 
  : 'https://api-m.sandbox.paypal.com';

import { StoreIntelligenceEngine } from './src/StoreIntelligenceEngine';

// Lazy initialized clients
let stripeClient: Stripe | null = null;
let genAI: GoogleGenerativeAI | null = null;
let intelligenceEngine: StoreIntelligenceEngine | null = null;

function getIntelligenceEngine() {
  if (!intelligenceEngine && process.env.GEMINI_API_KEY) {
    intelligenceEngine = new StoreIntelligenceEngine(process.env.GEMINI_API_KEY, db);
  }
  return intelligenceEngine;
}

function getStripe() {
  if (!stripeClient && process.env.STRIPE_SECRET_KEY) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

function getGemini() {
  if (!genAI && process.env.GEMINI_API_KEY) {
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return genAI;
}

/**
 * PayPal Service Logic
 */
async function getPayPalAccessToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const response = await axios.post(`${PAYPAL_API}/v1/oauth2/token`, 'grant_type=client_credentials', {
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  return response.data.access_token;
}

/**
 * CJDropshipping Bridge Utility
 */
const CJ_API_URL = 'https://developers.cjdropshipping.com/api2.0/v1';

async function getCJAccessToken(apiKey: string) {
  try {
    const response = await axios.post(`${CJ_API_URL}/authentication/getAccessToken`, {
      apiKey: apiKey
    });
    
    if (response.data.success) {
      return response.data.data.accessToken;
    }
    throw new Error(response.data.message || 'Failed to fetch access token');
  } catch (error: any) {
    console.error('CJ Auth Failure:', error.response?.data || error.message);
    throw error;
  }
}

async function triggerCJOrder(orderId: string, orderData: any, shippingInfo: any) {
  try {
    const token = await db.collection('settings').doc('cj_config').get().then(d => d.data()?.accessToken || process.env.CJ_ACCESS_TOKEN);
    
    const cjPayload = {
      orderNumber: orderId,
      shippingZip: shippingInfo.postcode,
      shippingName: shippingInfo.name,
      shippingAddress: shippingInfo.address,
      shippingCity: shippingInfo.city,
      shippingPhone: shippingInfo.phone,
      shippingProvince: shippingInfo.province || "N/A",
      shippingCountry: shippingInfo.country,
      fromCountry: shippingInfo.country === 'United Kingdom' ? 'UK' : 'US',
      orderSource: 'LuxeFlow_Direct',
      remark: "BLIND_DROPSHIPPING: NO INVOICE, LUXURY PACKAGING ONLY",
      products: orderData.items.map((item: any) => ({
        variantId: item.externalId || item.id,
        quantity: item.quantity
      }))
    };

    const response = await axios.post(`${CJ_API_URL}/order/create`, cjPayload, {
      headers: { 'CJ-Access-Token': token }
    });

    if (response.data.success) {
      await db.collection('orders').doc(orderId).update({
        supplierOrderId: response.data.data.orderId,
        status: 'PROCESSING',
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    
    return response.data;
  } catch (error) {
    console.error('CJ Bridge Failure:', error);
    throw error;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));

  const auth = requireAuth(db);
  const adminOnly = [auth, requireRole('ADMIN')];
  const staffOnly = [auth, requireRole('ADMIN', 'SELLER')];
  const aiLimiter = rateLimit({ windowMs: 60_000, max: 20 });
  const checkoutLimiter = rateLimit({ windowMs: 60_000, max: 30 });

  // AI Marketing & Basic Routes...
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.post('/api/ai/generate-description', aiLimiter, ...staffOnly, async (req, res) => {
    try {
      const productName = cleanText(req.body.productName, 200);
      const targetMarket = req.body.targetMarket === 'US' ? 'US' : 'UK';
      if (!productName) return res.status(400).json({ error: 'productName is required' });
      const ai = getGemini();
      if (!ai) return res.status(500).json({ error: 'Gemini API not configured' });
      const model = ai.getGenerativeModel({ model: GEMINI_MODEL });
      const prompt = `Write a high-end, luxury product description for '${productName}' targeting the ${targetMarket} market. 
                     Use sophisticated ${targetMarket === 'UK' ? 'British English' : 'American English'}. 
                     Focus on quality, exclusivity, and lifestyle. Include SEO-optimized metadata and keywords.`;
      const result = await model.generateContent(prompt);
      const response = await result.response;
      res.json({ description: response.text() });
    } catch (error: any) { sendError(res, error); }
  });

  // --- ORDER MANAGEMENT ---

  app.get('/api/orders', ...adminOnly, async (req, res) => {
    try {
      const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').get();
      const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      res.json(orders);
    } catch (error: any) {
      sendError(res, error);
    }
  });

  // --- SUPPLIER & SETTINGS ---

  app.post('/api/supplier/cj/auth', ...adminOnly, async (req, res) => {
    try {
      const apiKey = cleanText(req.body.apiKey, 200);
      if (!apiKey) return res.status(400).json({ error: 'apiKey is required' });
      const token = await getCJAccessToken(apiKey);
      
      // Persist token for backend use
      await db.collection('settings').doc('cj_config').set({
        accessToken: token,
        updatedAt: FieldValue.serverTimestamp()
      });

      // Never send the supplier token back to the browser.
      res.json({ success: true });
    } catch (error: any) {
      sendError(res, error);
    }
  });

  async function getActiveCJToken() {
    const doc = await db.collection('settings').doc('cj_config').get();
    return doc.exists ? doc.data()?.accessToken : process.env.CJ_ACCESS_TOKEN;
  }

  app.post('/api/orders/sync-tracking', ...adminOnly, async (req, res) => {
    try {
      const orderId = cleanText(req.body.orderId, 128);
      const supplierOrderId = cleanText(req.body.supplierOrderId, 128);
      if (!supplierOrderId) return res.status(400).json({ error: 'Supplier Order ID required' });
      
      const token = await getActiveCJToken();
      
      const response = await axios.get(`${CJ_API_URL}/order/tail/query?orderId=${encodeURIComponent(supplierOrderId)}`, {
        headers: { 'CJ-Access-Token': token }
      });

      if (response.data.success && response.data.data.trackingNumber) {
        await db.collection('orders').doc(orderId).update({
          trackingNumber: response.data.data.trackingNumber,
          status: 'SHIPPED',
          updatedAt: FieldValue.serverTimestamp()
        });
        res.json({ success: true, tracking: response.data.data.trackingNumber });
      } else {
        res.json({ success: false, message: 'Tracking not available yet' });
      }
    } catch (error: any) {
      sendError(res, error);
    }
  });

  app.post('/api/paypal/create-order', checkoutLimiter, auth, async (req: AuthedRequest, res) => {
    try {
      const priced = priceCart(req.body.items);
      const accessToken = await getPayPalAccessToken();

      const response = await axios.post(`${PAYPAL_API}/v2/checkout/orders`, {
        intent: 'CAPTURE',
        purchase_units: [{
          amount: {
            currency_code: priced.currency,
            value: priced.total,
            breakdown: { item_total: { currency_code: priced.currency, value: priced.total } },
          },
          items: priced.items.map(i => ({
            name: i.name.slice(0, 127),
            sku: i.id,
            quantity: String(i.quantity),
            unit_amount: { currency_code: priced.currency, value: i.unitPrice.toFixed(2) },
          })),
        }],
        payment_source: {
          paypal: { experience_context: { shipping_preference: 'GET_FROM_FILE', user_action: 'PAY_NOW', brand_name: 'LuxeDoow' } },
        },
      }, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      const now = FieldValue.serverTimestamp();
      await db.collection('orders').doc(response.data.id).set({
        status: 'PENDING',
        total: Number(priced.total),
        amount: Number(priced.total),
        currency: priced.currency,
        items: priced.items,
        productName: priced.items.map(i => i.name).join(', '),
        buyerId: req.user!.uid,
        userId: req.user!.uid,
        userEmail: req.user!.email || null,
        createdAt: now,
        timestamp: now,
      });

      res.json({ id: response.data.id });
    } catch (error: any) {
      sendError(res, error, error.status || 500);
    }
  });

  app.post('/api/paypal/capture-order', checkoutLimiter, auth, async (req: AuthedRequest, res) => {
    try {
      const orderID = cleanText(req.body.orderID, 64);
      if (!orderID) return res.status(400).json({ error: 'orderID is required' });

      const orderRef = db.collection('orders').doc(orderID);
      const orderDoc = await orderRef.get();
      const orderData = orderDoc.data();
      if (!orderDoc.exists || orderData?.buyerId !== req.user!.uid) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (orderData.status !== 'PENDING') {
        return res.json({ id: orderID, status: 'COMPLETED', alreadyCaptured: true });
      }

      const accessToken = await getPayPalAccessToken();
      const response = await axios.post(`${PAYPAL_API}/v2/checkout/orders/${orderID}/capture`, {}, {
        headers: { Authorization: `Bearer ${accessToken}`, 'PayPal-Request-Id': `capture-${orderID}` }
      });

      if (response.data.status !== 'COMPLETED') {
        return res.status(402).json({ error: 'Payment was not completed', status: response.data.status });
      }

      const capture = response.data.purchase_units?.[0]?.payments?.captures?.[0];
      const paidValue = capture?.amount?.value;
      const paidCurrency = capture?.amount?.currency_code;
      const amountMatches = Number(paidValue) === Number(orderData.total) && paidCurrency === orderData.currency;

      // Prefer the address PayPal collected; fall back to the one saved in the profile.
      const shippingInfo = shippingFromPayPal(response.data) || (req.body.shippingInfo && typeof req.body.shippingInfo === 'object' ? req.body.shippingInfo : null);

      await orderRef.update({
        status: amountMatches ? 'PAID' : 'REVIEW',
        shippingAddress: shippingInfo,
        paymentIntentId: capture?.id || response.data.id,
        paidAmount: paidValue ?? null,
        updatedAt: FieldValue.serverTimestamp()
      });

      if (amountMatches && shippingInfo) {
        const engine = getIntelligenceEngine();
        if (engine) {
          const token = await getActiveCJToken();
          engine.handleAutoFulfillment(orderID, orderData, shippingInfo, token)
            .then(result => {
              if (result?.success && 'cjOrderId' in result) {
                return orderRef.update({
                  supplierOrderId: result.cjOrderId,
                  status: 'PROCESSING',
                  updatedAt: FieldValue.serverTimestamp(),
                });
              }
            })
            .catch(e => console.error('Engine Fulfillment Error:', e));
        } else {
          triggerCJOrder(orderID, orderData, shippingInfo).catch(e => console.error('CJ Initial sync failed:', e));
        }
      }

      res.json({ id: orderID, status: 'COMPLETED' });
    } catch (error: any) {
      sendError(res, error);
    }
  });

  // --- STORE INTELLIGENCE ENGINE ENDPOINTS ---
  app.post('/api/engine/localize', aiLimiter, ...staffOnly, async (req, res) => {
    try {
      const { rawData, targetMarket } = req.body;
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
      const localized = await engine.localizeProduct(rawData, targetMarket);
      res.json(localized);
    } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/engine/visual-enhance', aiLimiter, ...staffOnly, async (req, res) => {
    try {
      const { imageUrl, style } = req.body;
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
      const enhancedUrl = await engine.enhanceProductImage(imageUrl, style);
      res.json({ url: enhancedUrl });
    } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/engine/profit-guardian', ...adminOnly, async (req, res) => {
    try {
       const { productId, currentCost } = req.body;
       const engine = getIntelligenceEngine();
       if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
       const newPrice = await engine.runProfitGuardian(productId, currentCost, 20);
       res.json({ success: true, newPrice });
    } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/engine/ad-gen', aiLimiter, ...staffOnly, async (req, res) => {
    try {
       const { condition, city } = req.body;
       const engine = getIntelligenceEngine();
       if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
       const script = await engine.generatePredictiveAdStrategy(condition, city);
       res.json({ script });
    } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/engine/chat', aiLimiter, auth, async (req: AuthedRequest, res) => {
     try {
        const message = cleanText(req.body.message, 1000);
        const orderId = req.body.orderId ? cleanText(req.body.orderId, 128) : undefined;
        if (!message) return res.status(400).json({ error: 'message is required' });
        const engine = getIntelligenceEngine();
        if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
        // Only let customers ask about their own orders.
        if (orderId && req.user!.role !== 'ADMIN') {
          const order = await db.collection('orders').doc(orderId).get();
          if (!order.exists || order.data()?.buyerId !== req.user!.uid) {
            return res.status(404).json({ error: 'Order not found' });
          }
        }
        const reply = await engine.resolveCustomerQuery(message, orderId);
        res.json({ reply });
     } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/engine/recommendations', aiLimiter, async (req, res) => {
    try {
      const history = Array.isArray(req.body.browsingHistory)
        ? req.body.browsingHistory.slice(-10).map((h: unknown) => cleanText(h, 100)).filter(Boolean)
        : [];
      if (history.length === 0) return res.json({ productIds: [], reasoning: '' });
      const engine = getIntelligenceEngine();
      if (!engine) return res.status(503).json({ error: 'AI Engine offline' });
      // Use the trusted server catalog, not whatever the browser sends.
      const recommendations = await engine.getRecommendations(history, CATALOG);
      res.json(recommendations);
    } catch (error: any) { sendError(res, error); }
  });

  app.post('/api/supplier/cj/search', ...staffOnly, async (req, res) => {
    try {
      const query = cleanText(req.body.query, 100);
      const token = await getActiveCJToken();
      
      const response = await axios.get(`${CJ_API_URL}/product/list?productName=${encodeURIComponent(query)}&pageSize=10`, {
        headers: { 'CJ-Access-Token': token }
      });

      res.json(response.data);
    } catch (error: any) {
      sendError(res, error);
    }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Vite middleware & startup
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LuxeFlow Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => { console.error('Failed to start server:', err); });

