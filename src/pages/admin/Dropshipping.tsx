import { useEffect, useMemo, useState } from 'react';
import { RefreshCcw, Search, ShieldCheck, Link2, Package, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { api, apiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass, money } from './shared';

interface Settings {
  fxRate: number;
  multiplier: number;
  fixedAdd: number;
  includeShipping: boolean;
  roundTo99: boolean;
  mrpMultiplier: number;
  currency: string;
  defaultCountryCode: string;
  fromCountryCode: string;
  autoSend: boolean;
  autoPay: boolean;
  autoSendCod: boolean;
  preferredLogistic: string;
  syncStock: boolean;
  syncPrices: boolean;
}

interface Status {
  connection: { connected: boolean; tokenExpires: string | null; viaEnv: boolean };
  balanceUsd: number | null;
  balanceError: string | null;
  settings: Settings;
  cjProducts: number | null;
  lastSync: string | null;
  lastSyncResult: { checked: number; updated: number; soldOut: number; costAlerts: number; errors: string[] } | null;
}

type Msg = { tone: 'error' | 'success'; text: string } | null;

/** Same rule the server uses, so the example matches what imports get. */
function priceFromCost(costUsd: number, shippingUsd: number, s: Settings) {
  let price = (costUsd + (s.includeShipping ? shippingUsd : 0)) * s.fxRate * s.multiplier + s.fixedAdd;
  price = s.roundTo99 ? (price >= 100 ? Math.ceil((price + 1) / 100) * 100 - 1 : Math.ceil((price + 1) / 10) * 10 - 1) : Math.round(price * 100) / 100;
  return price;
}

const label = 'block text-xs text-gray-500 mb-1.5';
const ghost = cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5');
const solid = cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white');

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: any }) {
  return (
    <label className="flex items-start gap-3 text-sm text-gray-300 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-[#B8995A]" />
      <span>{children}</span>
    </label>
  );
}

// ------------------------------------------------------------------ connect

function Connection({ status, reload }: { status: Status | null; reload: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [editing, setEditing] = useState(false);
  const connected = status?.connection.connected;

  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post('/supplier/cj/auth', { apiKey: apiKey.trim() });
      setApiKey('');
      setEditing(false);
      setMsg({ tone: 'success', text: 'Connected to CJ. The key is kept on the server and renews the connection by itself.' });
      reload();
    } catch (e) {
      setMsg({ tone: 'error', text: apiError(e, 'CJ did not accept that key.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-display font-bold flex items-center gap-2"><ShieldCheck size={18} className="text-luxury-gold" /> CJ Dropshipping</h3>
          <p className="text-sm text-gray-400 mt-1">
            {status === null ? 'Checking…' : connected ? 'Connected.' : 'Not connected yet.'}
            {connected && status?.balanceUsd != null && <> CJ balance: <span className="text-white">${status.balanceUsd.toFixed(2)}</span>.</>}
            {connected && status?.cjProducts != null && <> {status.cjProducts} CJ product{status.cjProducts === 1 ? '' : 's'} in your shop.</>}
          </p>
          {connected && status?.balanceError && <p className="text-xs text-amber-300 mt-1">Balance not available: {status.balanceError}</p>}
        </div>
        {connected && !editing && !status?.connection.viaEnv && <button onClick={() => setEditing(true)} className={ghost}>Change API key</button>}
      </div>
      {(!connected || editing) && (
        <>
          <p className="text-sm text-gray-400">In CJ, open My CJ › Authorization › API, add an API key and paste it here.</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input type="password" autoComplete="off" className={cn(inputClass, 'font-mono')} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="CJ API key" aria-label="CJ API key" />
            <button onClick={connect} disabled={busy || !apiKey.trim()} className={cn(solid, 'shrink-0')}>
              {busy && <RefreshCcw size={14} className="animate-spin" />} Connect
            </button>
          </div>
        </>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Card>
  );
}

// ------------------------------------------------------------------ rules

function Rules({ status, onSaved }: { status: Status | null; onSaved: (s: Settings) => void }) {
  const [form, setForm] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => { if (status && !form) setForm(status.settings); }, [status, form]);
  if (!form) return <Card><p className="text-sm text-gray-500">Loading your rules…</p></Card>;

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const numField = (k: keyof Settings, text: string, hint?: string) => (
    <div>
      <label className={label}>{text}</label>
      <input className={inputClass} inputMode="decimal" value={String(form[k])} onChange={(e) => set(k, e.target.value as any)} />
      {hint && <p className="text-xs text-gray-600 mt-1">{hint}</p>}
    </div>
  );
  const exampleSettings = { ...form, fxRate: Number(form.fxRate) || 0, multiplier: Number(form.multiplier) || 0, fixedAdd: Number(form.fixedAdd) || 0 };
  const example = priceFromCost(5, 3, exampleSettings);
  const exampleProfit = example - (5 + 3) * exampleSettings.fxRate;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.post('/dropship/settings', {
        ...form,
        fxRate: Number(form.fxRate),
        multiplier: Number(form.multiplier),
        fixedAdd: Number(form.fixedAdd),
        mrpMultiplier: Number(form.mrpMultiplier),
      });
      setForm(res.data.settings);
      onSaved(res.data.settings);
      setMsg({ tone: 'success', text: 'Saved. New imports use these rules.' });
    } catch (e) {
      setMsg({ tone: 'error', text: apiError(e, 'Your rules could not be saved.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-6">
      <div>
        <h3 className="text-lg font-display font-bold">Pricing and automation</h3>
        <p className="text-sm text-gray-400 mt-1">How imported products are priced, and what happens when an order comes in.</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {numField('fxRate', `${form.currency} per US dollar`, 'CJ prices are in dollars.')}
        {numField('multiplier', 'Price multiplier', '2.5 means 2.5 × what CJ charges you.')}
        {numField('fixedAdd', `Add a fixed amount (${form.currency})`)}
        {numField('mrpMultiplier', 'MRP multiplier', 'Crossed-out price shown above yours. 0 hides it.')}
      </div>
      <div className="flex flex-col gap-3">
        <Toggle checked={form.includeShipping} onChange={(v) => set('includeShipping', v)}>Include CJ shipping in the price, so delivery looks free to the customer</Toggle>
        <Toggle checked={form.roundTo99} onChange={(v) => set('roundTo99', v)}>Round prices to end in 99</Toggle>
      </div>
      <p className="text-sm text-gray-300 border-l-2 border-luxury-gold pl-4">
        Example: a product that costs you $5, with $3 shipping, sells for <span className="text-white font-semibold">{money(example, form.currency)}</span>. You keep about {money(exampleProfit, form.currency)} before payment fees.
      </p>

      <div className="grid sm:grid-cols-3 gap-4">
        <div>
          <label className={label}>Most customers live in (country code)</label>
          <input className={inputClass} maxLength={2} value={form.defaultCountryCode} onChange={(e) => set('defaultCountryCode', e.target.value.toUpperCase())} />
          <p className="text-xs text-gray-600 mt-1">Used for shipping estimates. IN is India.</p>
        </div>
        <div>
          <label className={label}>Ships from (country code)</label>
          <input className={inputClass} maxLength={2} value={form.fromCountryCode} onChange={(e) => set('fromCountryCode', e.target.value.toUpperCase())} />
          <p className="text-xs text-gray-600 mt-1">CN for CJ's China warehouses.</p>
        </div>
        <div>
          <label className={label}>Preferred shipping method</label>
          <input className={inputClass} value={form.preferredLogistic} onChange={(e) => set('preferredLogistic', e.target.value)} placeholder="Cheapest" />
          <p className="text-xs text-gray-600 mt-1">e.g. CJPacket Ordinary. Blank uses the cheapest.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6 pt-2 border-t border-white/5">
        <div className="space-y-3 pt-4">
          <div className="text-xs text-gray-500">When an order is paid</div>
          <Toggle checked={form.autoSend} onChange={(v) => set('autoSend', v)}>Send it to CJ by itself</Toggle>
          <Toggle checked={form.autoPay} onChange={(v) => set('autoPay', v)}>Pay CJ from my CJ balance straight away</Toggle>
          <Toggle checked={form.autoSendCod} onChange={(v) => set('autoSendCod', v)}>Send cash on delivery orders too (off: you send them after checking)</Toggle>
        </div>
        <div className="space-y-3 pt-4">
          <div className="text-xs text-gray-500">Every day</div>
          <Toggle checked={form.syncStock} onChange={(v) => set('syncStock', v)}>Copy CJ stock, and mark products sold out when CJ runs out</Toggle>
          <Toggle checked={form.syncPrices} onChange={(v) => set('syncPrices', v)}>Re-price products when CJ changes its cost</Toggle>
          <p className="text-xs text-gray-600">Tracking numbers are fetched every day either way, and customers get an email when their order ships.</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={busy} className={solid}>{busy && <RefreshCcw size={14} className="animate-spin" />} Save rules</button>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Card>
  );
}

// ------------------------------------------------------------------ preview + import

interface Preview {
  pid: string;
  name: string;
  images: string[];
  description: string;
  category: string;
  shipping: { usd: number; method: string | null; to: string };
  price: number;
  mrp: number | null;
  costLocal: number;
  shippingLocal: number;
  currency: string;
  variants: { vid: string; name: string; costUsd: number; price: number; stock: number | null }[];
  productId: string | null;
}

function ImportPanel({ pid, onDone, onClose }: { pid: string; onDone: (pid: string, productId: string) => void; onClose: () => void; key?: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState<'draft' | 'publish' | null>(null);
  const [done, setDone] = useState<{ name: string; status: string } | null>(null);

  useEffect(() => {
    let live = true;
    setPreview(null);
    setError('');
    api.post('/dropship/preview', { pid })
      .then((r) => { if (live) { setPreview(r.data); setCategory(r.data.category || ''); } })
      .catch((e) => live && setError(apiError(e, 'CJ did not return that product.')));
    return () => { live = false; };
  }, [pid]);

  const doImport = async (publish: boolean) => {
    setBusy(publish ? 'publish' : 'draft');
    setError('');
    try {
      const r = await api.post('/dropship/import', { pid, publish, category });
      setDone({ name: r.data.name, status: r.data.status });
      onDone(pid, r.data.productId);
    } catch (e) {
      setError(apiError(e, 'The product could not be imported.'));
    } finally {
      setBusy(null);
    }
  };

  const profit = preview ? preview.price - preview.costLocal - preview.shippingLocal : 0;

  return (
    <Card className="space-y-5 border-luxury-gold/30">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-lg font-display font-bold">Import from CJ</h3>
        <button onClick={onClose} className="text-sm text-gray-400 hover:text-white">Close</button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!preview && !error && <p className="text-sm text-gray-500 flex items-center gap-2"><RefreshCcw size={14} className="animate-spin" /> Getting the product, its options and a shipping quote from CJ…</p>}
      {preview && (
        <div className="grid md:grid-cols-[220px_1fr] gap-6">
          <div className="space-y-2">
            {preview.images[0] && <img src={preview.images[0]} alt="" className="w-full aspect-square object-cover bg-white/5" />}
            <div className="grid grid-cols-4 gap-1">
              {preview.images.slice(1, 5).map((src) => <img key={src} src={src} alt="" className="aspect-square object-cover bg-white/5" />)}
            </div>
            <p className="text-xs text-gray-600">{preview.images.length} photos</p>
          </div>
          <div className="space-y-4 min-w-0">
            <div>
              <div className="text-white font-semibold">{preview.name}</div>
              <p className="text-xs text-gray-500 mt-1 line-clamp-3">{preview.description}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div><div className="text-xs text-gray-500">Your price</div><div className="text-white text-lg">{money(preview.price, preview.currency)}</div>{preview.mrp && <div className="text-xs text-gray-600 line-through">{money(preview.mrp, preview.currency)}</div>}</div>
              <div><div className="text-xs text-gray-500">CJ cost</div><div className="text-gray-300">{money(preview.costLocal, preview.currency)}</div></div>
              <div><div className="text-xs text-gray-500">Shipping to {preview.shipping.to}</div><div className="text-gray-300">{money(preview.shippingLocal, preview.currency)}</div><div className="text-xs text-gray-600 truncate">{preview.shipping.method || 'No quote'}</div></div>
              <div><div className="text-xs text-gray-500">You keep</div><div className={profit > 0 ? 'text-green-400' : 'text-red-300'}>{money(profit, preview.currency)}</div></div>
            </div>
            {preview.variants.length > 1 && (
              <div className="max-h-48 overflow-y-auto border border-white/5">
                <table className="w-full text-xs">
                  <thead className="text-gray-500 text-left sticky top-0 bg-[#1D1F24]"><tr><th className="p-2 font-normal">Option</th><th className="p-2 font-normal">CJ cost</th><th className="p-2 font-normal">Your price</th><th className="p-2 font-normal">CJ stock</th></tr></thead>
                  <tbody>
                    {preview.variants.map((v) => (
                      <tr key={v.vid} className="border-t border-white/5 text-gray-300">
                        <td className="p-2">{v.name}</td><td className="p-2">${v.costUsd}</td><td className="p-2">{money(v.price, preview.currency)}</td><td className="p-2">{v.stock ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {done ? (
              <Notice tone="success">
                {done.status === 'active' ? `"${done.name}" is live in your shop.` : `"${done.name}" is saved as a hidden draft. Edit it in Products, then set it to Live.`}
              </Notice>
            ) : preview.productId ? (
              <Notice>This product is already in your shop. Edit it in Products.</Notice>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-48">
                  <label className={label}>Category in your shop</label>
                  <input className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Watches" />
                </div>
                <button onClick={() => doImport(false)} disabled={!!busy} className={ghost}>{busy === 'draft' && <RefreshCcw size={14} className="animate-spin" />} Import as draft</button>
                <button onClick={() => doImport(true)} disabled={!!busy} className={solid}>{busy === 'publish' && <RefreshCcw size={14} className="animate-spin" />} Import and publish</button>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ find

interface Found { pid: string; name: string; image: string; costUsd: number | null; inventory: number | null; estimatedPrice: number | null; productId: string | null }

function Find({ currency, connected }: { currency: string; connected: boolean }) {
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<{ total: number; products: Found[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [imported, setImported] = useState<Record<string, string>>({});

  const run = async (p: number) => {
    if (!query.trim()) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/dropship/search', { query: query.trim(), page: p });
      setResults(r.data);
      setPage(p);
    } catch (e) {
      setError(apiError(e, 'CJ search did not work.'));
    } finally {
      setBusy(false);
    }
  };

  const fromLink = () => {
    const text = link.trim();
    const m = text.match(/-p-([A-Za-z0-9-]{6,})\.html/i) || text.match(/[?&](?:pid|id)=([A-Za-z0-9-]{6,})/i);
    const pid = m ? m[1] : /^[A-Za-z0-9-]{6,80}$/.test(text) ? text : '';
    if (!pid) return setError('That does not look like a CJ product link. Copy the address of a product page on cjdropshipping.com.');
    setError('');
    setOpen(pid);
  };

  const pages = results ? Math.min(100, Math.ceil(results.total / 24)) : 0;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <h3 className="text-lg font-display font-bold">Find products</h3>
        {!connected && <Notice>Connect CJ above to search its catalogue.</Notice>}
        <form onSubmit={(e) => { e.preventDefault(); run(1); }} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input className={cn(inputClass, 'pl-11')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search CJ: leather wallet, smart watch, ceramic vase…" aria-label="Search CJ products" />
          </div>
          <button type="submit" disabled={busy || !query.trim() || !connected} className={cn(solid, 'shrink-0')}>{busy && <RefreshCcw size={14} className="animate-spin" />} Search CJ</button>
        </form>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Link2 size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input className={cn(inputClass, 'pl-11')} value={link} onChange={(e) => setLink(e.target.value)} placeholder="Or paste a CJ product link" aria-label="CJ product link" />
          </div>
          <button onClick={fromLink} disabled={!link.trim() || !connected} className={cn(ghost, 'shrink-0')}>Import from link</button>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </Card>

      {open && (
        <ImportPanel
          key={open}
          pid={open}
          onClose={() => setOpen(null)}
          onDone={(pid, productId) => setImported((m) => ({ ...m, [pid]: productId }))}
        />
      )}

      {results && (
        results.products.length === 0 ? (
          <Notice>CJ found nothing for "{query}". Try a simpler word.</Notice>
        ) : (
          <>
            <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {results.products.map((p) => {
                const inShop = p.productId || imported[p.pid];
                return (
                  <li key={p.pid} className="border border-white/[0.08] bg-white/[0.02] flex flex-col">
                    <div className="aspect-square bg-white/5 overflow-hidden">
                      {p.image && <img src={p.image} alt="" loading="lazy" className="w-full h-full object-cover" />}
                    </div>
                    <div className="p-3 flex-1 flex flex-col gap-2">
                      <div className="text-sm text-white line-clamp-2 min-h-[2.5rem]">{p.name}</div>
                      <div className="text-xs text-gray-500">
                        CJ ${p.costUsd ?? '—'}{p.estimatedPrice != null && <> · about {money(p.estimatedPrice, currency)} before shipping</>}
                      </div>
                      {p.inventory != null && <div className="text-xs text-gray-600">{p.inventory.toLocaleString('en-IN')} in CJ stock</div>}
                      <div className="mt-auto pt-2">
                        {inShop ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-400"><Check size={14} /> In your shop</span>
                        ) : (
                          <button onClick={() => { setOpen(p.pid); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={cn(ghost, 'w-full py-2')}>
                            <Package size={14} /> Preview and import
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {pages > 1 && (
              <div className="flex items-center justify-center gap-4 text-sm text-gray-400">
                <button onClick={() => run(page - 1)} disabled={busy || page <= 1} className={ghost} aria-label="Previous page"><ChevronLeft size={16} /></button>
                Page {page} of {pages}
                <button onClick={() => run(page + 1)} disabled={busy || page >= pages} className={ghost} aria-label="Next page"><ChevronRight size={16} /></button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

// ------------------------------------------------------------------ sync

function Sync({ status, reload }: { status: Status | null; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const last = status?.lastSyncResult;

  const run = async () => {
    setBusy(true);
    setMsg(null);
    const total = { checked: 0, updated: 0, soldOut: 0, costAlerts: 0 };
    try {
      // The server works through products in batches; keep going until the round is done.
      for (let i = 0; i < 20; i++) {
        const r = (await api.post('/dropship/sync')).data;
        total.checked += r.checked; total.updated += r.updated; total.soldOut += r.soldOut; total.costAlerts += r.costAlerts;
        if (r.errors?.length) setMsg({ tone: 'error', text: r.errors.join(' · ') });
        if (r.done) break;
      }
      setMsg((m) => m ?? { tone: 'success', text: `Checked ${total.checked} products: ${total.updated} updated, ${total.soldOut} now sold out${total.costAlerts ? `, ${total.costAlerts} with a changed CJ cost` : ''}.` });
      reload();
    } catch (e) {
      setMsg({ tone: 'error', text: apiError(e, 'The sync stopped.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-display font-bold">Stock, costs and tracking</h3>
          <p className="text-sm text-gray-400 mt-1">
            Runs every day at 9:00 (India time).
            {status?.lastSync && <> Last run {new Date(status.lastSync).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{last && <>: {last.checked} checked, {last.updated} updated, {last.soldOut} sold out</>}.</>}
          </p>
        </div>
        <button onClick={run} disabled={busy || !status?.connection.connected} className={ghost}>{busy && <RefreshCcw size={14} className="animate-spin" />} Sync now</button>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Card>
  );
}

export default function Dropshipping() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const load = () =>
    api.get('/dropship/status')
      .then((r) => { setStatus(r.data); setError(''); })
      .catch((e) => setError(apiError(e, 'Dropshipping settings could not be loaded.')));
  useEffect(() => { load(); }, []);
  const currency = useMemo(() => status?.settings.currency || 'INR', [status]);

  return (
    <div className="space-y-6">
      {error && <Notice tone="error">{error}</Notice>}
      <Connection status={status} reload={load} />
      <Find currency={currency} connected={!!status?.connection.connected} />
      <Rules status={status} onSaved={(settings) => setStatus((s) => (s ? { ...s, settings } : s))} />
      <Sync status={status} reload={load} />
    </div>
  );
}
