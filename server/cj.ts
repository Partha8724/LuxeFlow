/**
 * CJ Dropshipping, the way a Shopify dropshipping app works:
 *   - browse CJ's catalogue and import a product in one click, priced by your rules
 *   - send each paid order to CJ, choosing the shipping method, and pay it from your CJ balance
 *   - keep stock, costs and tracking in step with CJ every day
 *
 * Endpoints follow CJ API 2.0 (https://developers.cjdropshipping.com/en/api/api2/).
 * Set CJ_API_URL to point at a test server; it defaults to CJ's live API.
 */
import axios, { type AxiosRequestConfig } from 'axios';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

const BASE = () => process.env.CJ_API_URL || 'https://developers.cjdropshipping.com/api2.0/v1';

// ------------------------------------------------------------------ settings

export interface DropshipSettings {
  /** Rupees (or your store currency) per US dollar, for turning CJ costs into prices. */
  fxRate: number;
  /** Selling price = (cost + shipping) × multiplier + fixed amount. */
  multiplier: number;
  fixedAdd: number;
  includeShipping: boolean;
  /** Round prices up so they end in 99 (₹1,299 rather than ₹1,263). */
  roundTo99: boolean;
  /** Show a crossed-out MRP this many times the price; 0 turns it off. */
  mrpMultiplier: number;
  currency: string;
  /** Where buyers mostly live, for shipping estimates while importing. */
  defaultCountryCode: string;
  fromCountryCode: string;
  /** Send paid orders to CJ by themselves. */
  autoSend: boolean;
  /** Also pay CJ from your CJ balance straight away. */
  autoPay: boolean;
  /** Cash on delivery orders are sent only when you press the button, unless this is on. */
  autoSendCod: boolean;
  /** Use this shipping method when CJ offers it; otherwise the cheapest. */
  preferredLogistic: string;
  /** Daily sync: copy CJ stock onto products and options. */
  syncStock: boolean;
  /** Daily sync: re-price when CJ's cost changes. Off by default so prices never move without you. */
  syncPrices: boolean;
}

export const DEFAULT_DROPSHIP: DropshipSettings = {
  fxRate: 85,
  multiplier: 2.5,
  fixedAdd: 0,
  includeShipping: true,
  roundTo99: true,
  mrpMultiplier: 1.3,
  currency: 'INR',
  defaultCountryCode: 'IN',
  fromCountryCode: 'CN',
  autoSend: true,
  autoPay: false,
  autoSendCod: false,
  preferredLogistic: '',
  syncStock: true,
  syncPrices: false,
};

const num = (v: any, fallback: number, min = 0, max = 1e7) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

export function cleanSettings(raw: any): DropshipSettings {
  const d = DEFAULT_DROPSHIP;
  const code = (v: any, f: string) => (typeof v === 'string' && /^[A-Za-z]{2}$/.test(v.trim()) ? v.trim().toUpperCase() : f);
  return {
    fxRate: num(raw?.fxRate, d.fxRate, 0.01, 100000),
    multiplier: num(raw?.multiplier, d.multiplier, 1, 20),
    fixedAdd: num(raw?.fixedAdd, d.fixedAdd, 0, 1e6),
    includeShipping: raw?.includeShipping !== undefined ? raw.includeShipping === true : d.includeShipping,
    roundTo99: raw?.roundTo99 !== undefined ? raw.roundTo99 === true : d.roundTo99,
    mrpMultiplier: raw?.mrpMultiplier === 0 ? 0 : num(raw?.mrpMultiplier, d.mrpMultiplier, 1, 5),
    currency: typeof raw?.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency) ? raw.currency : d.currency,
    defaultCountryCode: code(raw?.defaultCountryCode, d.defaultCountryCode),
    fromCountryCode: code(raw?.fromCountryCode, d.fromCountryCode),
    autoSend: raw?.autoSend !== undefined ? raw.autoSend === true : d.autoSend,
    autoPay: raw?.autoPay === true,
    autoSendCod: raw?.autoSendCod === true,
    preferredLogistic: typeof raw?.preferredLogistic === 'string' ? raw.preferredLogistic.trim().slice(0, 80) : '',
    syncStock: raw?.syncStock !== undefined ? raw.syncStock === true : d.syncStock,
    syncPrices: raw?.syncPrices === true,
  };
}

/** Turns a CJ cost in US dollars into a selling price in the store currency. */
export function priceFromCost(costUsd: number, shippingUsd: number, s: DropshipSettings) {
  const base = (costUsd + (s.includeShipping ? shippingUsd : 0)) * s.fxRate;
  let price = base * s.multiplier + s.fixedAdd;
  if (s.roundTo99) {
    // ₹1,263 → ₹1,299; small prices end in 9 (₹87 → ₹89).
    price = price >= 100 ? Math.ceil((price + 1) / 100) * 100 - 1 : Math.ceil((price + 1) / 10) * 10 - 1;
  } else {
    price = Math.round(price * 100) / 100;
  }
  const mrp = s.mrpMultiplier > 1 ? (s.roundTo99 ? Math.ceil((price * s.mrpMultiplier + 1) / 100) * 100 - 1 : Math.round(price * s.mrpMultiplier)) : null;
  return { price, mrp, costLocal: Math.round(costUsd * s.fxRate * 100) / 100, shippingLocal: Math.round(shippingUsd * s.fxRate * 100) / 100 };
}

/** Accepts a CJ product link or a bare product ID. */
export function parsePid(input: string): string | null {
  const text = String(input || '').trim();
  const fromUrl = text.match(/-p-([A-Za-z0-9-]{6,})\.html/i) || text.match(/[?&](?:pid|id)=([A-Za-z0-9-]{6,})/i);
  if (fromUrl) return fromUrl[1];
  return /^[A-Za-z0-9-]{6,80}$/.test(text) ? text : null;
}

// Country names customers type, to the two-letter codes CJ needs.
const COUNTRY_CODES: Record<string, string> = {
  india: 'IN', bharat: 'IN', 'united kingdom': 'GB', uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB',
  'united states': 'US', 'united states of america': 'US', usa: 'US', us: 'US', america: 'US', canada: 'CA', australia: 'AU',
  'new zealand': 'NZ', ireland: 'IE', germany: 'DE', france: 'FR', spain: 'ES', italy: 'IT', netherlands: 'NL', belgium: 'BE',
  portugal: 'PT', sweden: 'SE', norway: 'NO', denmark: 'DK', finland: 'FI', switzerland: 'CH', austria: 'AT', poland: 'PL',
  'united arab emirates': 'AE', uae: 'AE', 'saudi arabia': 'SA', qatar: 'QA', kuwait: 'KW', oman: 'OM', bahrain: 'BH',
  singapore: 'SG', malaysia: 'MY', 'sri lanka': 'LK', nepal: 'NP', bangladesh: 'BD', japan: 'JP', 'south africa': 'ZA',
  mexico: 'MX', brazil: 'BR', israel: 'IL', 'hong kong': 'HK', philippines: 'PH', thailand: 'TH', indonesia: 'ID',
};
export function countryCode(country: string): string | null {
  const c = String(country || '').trim();
  if (/^[A-Za-z]{2}$/.test(c)) return c.toUpperCase();
  return COUNTRY_CODES[c.toLowerCase()] || null;
}

// ------------------------------------------------------------------ client

export class CJError extends Error {
  constructor(message: string, public code?: number | string, public status = 502) {
    super(message);
  }
}

const ok = (d: any) => d && (d.result === true || d.success === true || d.code === 200);

/** Numbers like "12.50" or "3.20 -- 6.80" (a price range): takes the first. */
export const firstNumber = (v: any): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = String(v ?? '').match(/\d+(?:\.\d+)?/);
  return m && Number(m[0]) > 0 ? Number(m[0]) : null;
};

const stripHtml = (html: string) =>
  String(html || '')
    .replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim();

export function createCJ(db: Firestore) {
  const configRef = db.collection('settings').doc('cj_config');
  let cached: { token: string; expires: number } | null = null;

  async function requestToken(): Promise<string> {
    const snap = await configRef.get();
    const cfg = snap.data() || {};
    const now = Date.now();
    const exp = cfg.accessTokenExpiry ? Date.parse(cfg.accessTokenExpiry) : NaN;
    if (cfg.accessToken && (!Number.isFinite(exp) || exp - now > 60 * 60 * 1000)) return cfg.accessToken;

    // Expired or nearly: refresh, then fall back to the API key.
    if (cfg.refreshToken) {
      try {
        const r = await axios.post(`${BASE()}/authentication/refreshAccessToken`, { refreshToken: cfg.refreshToken }, { timeout: 15000 });
        if (ok(r.data) && r.data.data?.accessToken) {
          await saveTokens(r.data.data);
          return r.data.data.accessToken;
        }
      } catch { /* try the key */ }
    }
    const apiKey = process.env.CJ_API_KEY || cfg.apiKey;
    if (apiKey) return (await connect(apiKey)).accessToken;
    if (cfg.accessToken) return cfg.accessToken;
    if (process.env.CJ_ACCESS_TOKEN) return process.env.CJ_ACCESS_TOKEN;
    throw new CJError('CJ Dropshipping is not connected. Add your CJ API key in Studio > Dropshipping.', 'NOT_CONNECTED', 503);
  }

  async function saveTokens(d: any, apiKey?: string) {
    await configRef.set({
      accessToken: d.accessToken,
      accessTokenExpiry: d.accessTokenExpiryDate || null,
      refreshToken: d.refreshToken || null,
      refreshTokenExpiry: d.refreshTokenExpiryDate || null,
      ...(apiKey ? { apiKey } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    cached = null;
  }

  async function token() {
    if (cached && cached.expires > Date.now()) return cached.token;
    const t = await requestToken();
    cached = { token: t, expires: Date.now() + 5 * 60 * 1000 };
    return t;
  }

  /** Gets a token from an API key and keeps both, so the token can be renewed later. */
  async function connect(apiKey: string) {
    const r = await axios.post(`${BASE()}/authentication/getAccessToken`, { apiKey }, { timeout: 15000 });
    if (!ok(r.data) || !r.data.data?.accessToken) throw new CJError(r.data?.message || 'CJ did not accept that API key.', r.data?.code, 400);
    await saveTokens(r.data.data, apiKey);
    return r.data.data as { accessToken: string; accessTokenExpiryDate?: string };
  }

  async function call<T = any>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, opts: { params?: any; data?: any } = {}, retry = true): Promise<T> {
    const t = await token();
    const config: AxiosRequestConfig = {
      method,
      url: `${BASE()}${path}`,
      params: opts.params,
      data: opts.data,
      headers: { 'CJ-Access-Token': t, 'Content-Type': 'application/json' },
      timeout: 20000,
      // CJ repeats query keys for lists (trackNumber=A&trackNumber=B).
      paramsSerializer: { indexes: null },
    };
    try {
      const r = await axios.request(config);
      if (!ok(r.data)) {
        // 1600001: token invalid or expired.
        if (retry && /token/i.test(String(r.data?.message)) ) {
          cached = null;
          await configRef.set({ accessToken: null, accessTokenExpiry: null }, { merge: true });
          return call(method, path, opts, false);
        }
        throw new CJError(r.data?.message || 'CJ refused the request.', r.data?.code);
      }
      return r.data.data as T;
    } catch (e: any) {
      if (e instanceof CJError) throw e;
      const status = e?.response?.status;
      if (retry && (status === 401 || status === 403)) {
        cached = null;
        await configRef.set({ accessToken: null, accessTokenExpiry: null }, { merge: true });
        return call(method, path, opts, false);
      }
      if (status === 429) throw new CJError('CJ is limiting requests. Wait a minute and try again.', 429, 429);
      throw new CJError(e?.response?.data?.message || e?.message || 'CJ could not be reached.', status);
    }
  }

  // -------------------------------------------------------------- catalogue

  async function search(keyWord: string, page = 1, size = 20) {
    const data: any = await call('GET', '/product/listV2', { params: { keyWord, page, size: Math.min(size, 50) } });
    const lists = Array.isArray(data?.content) ? data.content.flatMap((c: any) => c.productList || []) : data?.list || [];
    return {
      total: Number(data?.totalRecords ?? data?.total ?? lists.length) || lists.length,
      products: lists.map((p: any) => ({
        pid: String(p.id ?? p.pid),
        name: String(p.nameEn ?? p.productNameEn ?? ''),
        image: String(p.bigImage ?? p.productImage ?? ''),
        costUsd: firstNumber(p.nowPrice) ?? firstNumber(p.discountPrice) ?? firstNumber(p.sellPrice),
        inventory: Number(p.warehouseInventoryNum ?? p.totalVerifiedInventory ?? 0) || null,
        sku: p.sku ?? p.productSku ?? null,
      })),
    };
  }

  async function product(pid: string) {
    const p: any = await call('GET', '/product/query', { params: { pid } });
    const images: string[] = Array.isArray(p.productImageSet) ? p.productImageSet : typeof p.productImage === 'string' ? (() => { try { return JSON.parse(p.productImage); } catch { return [p.productImage]; } })() : [];
    if (p.bigImage && !images.includes(p.bigImage)) images.unshift(p.bigImage);
    const variants = (Array.isArray(p.variants) ? p.variants : []).map((v: any) => {
      const inv = Array.isArray(v.inventories) ? v.inventories : [];
      const stock = inv.length ? inv.reduce((s: number, i: any) => s + (Number(i.totalInventory) || 0), 0) : null;
      return {
        vid: String(v.vid),
        name: String(v.variantKey || v.variantNameEn || v.variantSku || v.vid).slice(0, 80),
        sku: v.variantSku || null,
        image: v.variantImage || null,
        costUsd: firstNumber(v.variantSellPrice) ?? firstNumber(p.sellPrice) ?? 0,
        weight: Number(v.variantWeight) || null,
        stock,
      };
    });
    return {
      pid: String(p.pid || pid),
      name: String(p.productNameEn || ''),
      description: stripHtml(p.description || ''),
      images: [...new Set(images.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)))].slice(0, 10),
      category: String(p.categoryName || '').split('/').pop()?.trim() || '',
      costUsd: firstNumber(p.sellPrice) ?? 0,
      weight: Number(p.productWeight) || null,
      variants,
    };
  }

  // -------------------------------------------------------------- shipping

  async function freight(items: { vid: string; quantity: number }[], endCountryCode: string, startCountryCode = 'CN') {
    const data: any[] = await call('POST', '/logistic/freightCalculate', {
      data: { startCountryCode, endCountryCode, products: items.map((i) => ({ vid: i.vid, quantity: i.quantity })) },
    });
    return (Array.isArray(data) ? data : [])
      .map((o) => ({ name: String(o.logisticName), priceUsd: Number(o.totalPostageFee ?? o.logisticPrice) || 0, days: String(o.logisticAging || '') }))
      .filter((o) => o.name)
      .sort((a, b) => a.priceUsd - b.priceUsd);
  }

  // -------------------------------------------------------------- orders

  async function createOrder(input: {
    orderNumber: string;
    address: { name: string; street: string; city: string; state?: string; postcode: string; country: string; phone?: string };
    email?: string;
    logisticName: string;
    fromCountryCode: string;
    items: { vid: string; quantity: number; lineId?: string }[];
    pay: boolean;
  }) {
    const cc = countryCode(input.address.country);
    if (!cc) throw new CJError(`CJ needs a country code; "${input.address.country}" is not one we recognise. Edit the address and try again.`, 'COUNTRY', 400);
    const data: any = await call('POST', '/shopping/order/createOrderV2', {
      data: {
        orderNumber: input.orderNumber,
        shippingCountryCode: cc,
        shippingCountry: input.address.country,
        shippingProvince: input.address.state || input.address.city,
        shippingCity: input.address.city,
        shippingCustomerName: input.address.name,
        shippingAddress: input.address.street,
        shippingZip: input.address.postcode,
        shippingPhone: input.address.phone || '',
        email: input.email || '',
        logisticName: input.logisticName,
        fromCountryCode: input.fromCountryCode,
        // 2 = pay from CJ balance now, 3 = create the order and pay later.
        payType: input.pay ? 2 : 3,
        products: input.items.map((i) => ({ vid: i.vid, quantity: i.quantity, ...(i.lineId ? { storeLineItemId: i.lineId } : {}) })),
      },
    });
    return {
      cjOrderId: String(data?.orderId || ''),
      status: String(data?.orderStatus || ''),
      amountUsd: firstNumber(data?.actualPayment),
      interceptReasons: data?.interceptOrderReasons || null,
    };
  }

  const payBalance = (cjOrderId: string) => call('POST', '/shopping/pay/payBalance', { data: { orderId: cjOrderId } });
  const balance = async () => {
    const d: any = await call('GET', '/shopping/pay/getBalance');
    return { amountUsd: Number(d?.amount) || 0 };
  };

  async function order(cjOrderId: string) {
    const d: any = await call('GET', '/shopping/order/getOrderDetail', { params: { orderId: cjOrderId } });
    return {
      status: String(d?.orderStatus || ''),
      trackNumber: d?.trackNumber || null,
      logisticName: d?.logisticName || null,
      trackingUrl: d?.trackingUrl || null,
      amountUsd: firstNumber(d?.orderAmount ?? d?.productAmount),
    };
  }

  async function connection() {
    const snap = await configRef.get();
    const cfg = snap.data() || {};
    return {
      connected: Boolean(cfg.accessToken || cfg.apiKey || process.env.CJ_API_KEY || process.env.CJ_ACCESS_TOKEN),
      tokenExpires: cfg.accessTokenExpiry || null,
      viaEnv: Boolean(process.env.CJ_API_KEY),
    };
  }

  return { connect, connection, search, product, freight, createOrder, payBalance, balance, order, call };
}

export type CJClient = ReturnType<typeof createCJ>;
