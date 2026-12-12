import { useState } from 'react';
import { Search, RefreshCcw, ShieldCheck } from 'lucide-react';
import { api, apiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass } from './shared';
import { EMPTY_FORM, ProductEditor, ProductForm } from './Products';

function ConnectCJ() {
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const connect = async () => {
    if (!apiKey.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.post('/supplier/cj/auth', { apiKey: apiKey.trim() });
      setApiKey('');
      setMessage({ tone: 'success', text: 'CJ Dropshipping is connected. Paid orders for linked products are now sent to CJ automatically.' });
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e, 'CJ did not accept that key.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <h3 className="text-lg font-display flex items-center gap-2"><ShieldCheck size={18} className="text-luxury-gold" /> Connect CJ Dropshipping</h3>
      <p className="text-sm text-gray-400">Paste the API key from your CJ account (My CJ, Authorization, API). The key is used once to get an access token, which is stored on the server and never shown in the browser.</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <input type="password" autoComplete="off" className={cn(inputClass, 'font-mono')} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="CJ API key" />
        <button onClick={connect} disabled={busy || !apiKey.trim()} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white shrink-0')}>
          {busy && <RefreshCcw size={14} className="animate-spin" />} Connect
        </button>
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </Card>
  );
}

function FindProducts() {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<any[] | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProductForm | null>(null);

  const search = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/supplier/cj/search', { query: query.trim() });
      if (res.data?.success === false) throw { response: { data: { error: res.data.message } } };
      setResults(res.data?.data?.list || []);
    } catch (err) {
      setError(apiError(err, 'The search did not work.'));
      setResults(null);
    } finally {
      setBusy(false);
    }
  };

  const importProduct = async (item: any) => {
    setImporting(item.pid);
    setError('');
    try {
      const res = await api.post('/supplier/cj/product', { pid: item.pid });
      const p = res.data;
      const variants: any[] = p.variants || [];
      const costs = variants.map((v) => v.cost).filter((c: any) => typeof c === 'number');
      // Every CJ option comes across with its own variant ID, so the customer can pick one.
      setDraft({
        ...EMPTY_FORM,
        name: p.name || item.productNameEn || '',
        description: (p.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 5000),
        images: (p.images || [item.productImage]).filter((u: string) => typeof u === 'string' && u.startsWith('https://')),
        category: item.categoryName || '',
        status: 'draft',
        supplier: 'CJ',
        supplierId: p.pid || item.pid,
        externalId: variants.length === 1 ? variants[0].vid : '',
        variants: variants.length > 1
          ? variants.map((v) => ({ id: Math.random().toString(36).slice(2, 10), name: String(v.name || v.vid).slice(0, 80), price: '', externalId: v.vid, stock: '' }))
          : [],
        supplierCostNote: costs.length ? `CJ lists ${costs.length > 1 ? `$${Math.min(...costs)} to $${Math.max(...costs)}` : `$${costs[0]}`} per unit (US dollars).` : '',
      });
    } catch (err) {
      setError(apiError(err, 'That product could not be loaded from CJ.'));
    } finally {
      setImporting(null);
    }
  };

  return (
    <Card className="space-y-5">
      <h3 className="text-lg font-display flex items-center gap-2"><Search size={18} className="text-luxury-gold" /> Find products on CJ</h3>
      <form onSubmit={search} className="flex flex-col sm:flex-row gap-3">
        <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. leather tote bag" />
        <button type="submit" disabled={busy || !query.trim()} className={cn(buttonClass, 'border border-white/15 text-white hover:bg-white/5 shrink-0')}>
          {busy && <RefreshCcw size={14} className="animate-spin" />} Search
        </button>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {results && results.length === 0 && <p className="text-sm text-gray-500">CJ found nothing for that search.</p>}
      {results && results.length > 0 && (
        <ul className="divide-y divide-white/5">
          {results.map((r) => (
            <li key={r.pid} className="flex items-center gap-4 py-3">
              <div className="w-14 h-14 rounded-lg bg-white/5 overflow-hidden shrink-0">
                {r.productImage && <img src={r.productImage} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm text-white line-clamp-2">{r.productNameEn}</div>
                <div className="text-xs text-gray-500 mt-0.5">CJ price {r.sellPrice ? `$${r.sellPrice}` : 'not listed'}{r.categoryName && ` · ${r.categoryName}`}</div>
              </div>
              <button onClick={() => importProduct(r)} disabled={importing === r.pid} className={cn(buttonClass, 'border border-white/10 text-gray-300 hover:bg-white/5 shrink-0')}>
                {importing === r.pid && <RefreshCcw size={14} className="animate-spin" />} Add to store
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-600">Added products start hidden. Set your own price, check the details, then make them live.</p>
      {draft && <ProductEditor productId={null} initial={draft} onClose={() => setDraft(null)} />}
    </Card>
  );
}

export default function Suppliers() {
  return (
    <div className="space-y-6">
      <ConnectCJ />
      <FindProducts />
    </div>
  );
}
