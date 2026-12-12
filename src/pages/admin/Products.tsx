import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Plus, Pencil, Trash2, Wand2, X, RefreshCcw } from 'lucide-react';
import { db } from '../../lib/firebase';
import { api, apiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass, money } from './shared';

export interface ProductForm {
  name: string;
  description: string;
  price: string;
  mrp: string;
  currency: 'GBP' | 'USD' | 'INR';
  category: string;
  images: string;
  stock: string;
  status: 'active' | 'draft' | 'out_of_stock';
  supplier: 'Direct' | 'CJ';
  externalId: string;
  supplierId: string;
}

export const EMPTY_FORM: ProductForm = {
  name: '',
  description: '',
  price: '',
  mrp: '',
  currency: 'INR',
  category: '',
  images: '',
  stock: '',
  status: 'draft',
  supplier: 'Direct',
  externalId: '',
  supplierId: '',
};

function toForm(p: any): ProductForm {
  return {
    name: p.name || '',
    description: p.description || '',
    price: p.price != null ? String(p.price) : '',
    mrp: p.mrp != null ? String(p.mrp) : '',
    currency: p.currency === 'USD' || p.currency === 'INR' ? p.currency : 'GBP',
    category: p.category || '',
    images: (p.images || []).join('\n'),
    stock: typeof p.stock === 'number' ? String(p.stock) : '',
    status: p.status === 'active' || p.status === 'out_of_stock' ? p.status : 'draft',
    supplier: p.supplier === 'CJ' ? 'CJ' : 'Direct',
    externalId: p.externalId || '',
    supplierId: p.supplierId || '',
  };
}

function validate(f: ProductForm): string | null {
  if (!f.name.trim()) return 'Give the product a name.';
  const price = Number(f.price);
  if (!Number.isFinite(price) || price <= 0) return 'Enter a price above 0.';
  if (f.mrp.trim() && (!Number.isFinite(Number(f.mrp)) || Number(f.mrp) < price)) return 'The MRP must be a number at least as high as the price, or empty.';
  if (f.stock.trim() && (!Number.isInteger(Number(f.stock)) || Number(f.stock) < 0)) return 'Stock must be a whole number, or empty if you do not track it.';
  const images = f.images.split('\n').map((s) => s.trim()).filter(Boolean);
  if (images.some((u) => !/^https:\/\//.test(u))) return 'Each image must be a full web address starting with https://';
  if (f.status === 'active' && images.length === 0) return 'Add at least one image before showing the product in the shop.';
  if (f.supplier === 'CJ' && f.status === 'active' && !f.externalId.trim()) return 'CJ products need the CJ variant ID so orders can be sent to CJ.';
  return null;
}

function toData(f: ProductForm) {
  const stock = f.stock.trim() === '' ? null : Number(f.stock);
  return {
    name: f.name.trim().slice(0, 200),
    description: f.description.trim().slice(0, 5000),
    price: Math.round(Number(f.price) * 100) / 100,
    mrp: f.mrp.trim() && Number(f.mrp) > Number(f.price) ? Math.round(Number(f.mrp) * 100) / 100 : null,
    currency: f.currency,
    category: f.category.trim() || 'Other',
    images: f.images.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10),
    stock,
    status: stock === 0 && f.status === 'active' ? 'out_of_stock' : f.status,
    supplier: f.supplier,
    supplierId: f.supplier === 'CJ' ? f.supplierId.trim() : 'direct',
    externalId: f.supplier === 'CJ' ? f.externalId.trim() || null : null,
  };
}

export function ProductEditor({ productId, initial, onClose }: { productId: string | null; initial: ProductForm; onClose: () => void }) {
  const [form, setForm] = useState<ProductForm>(initial);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    const problem = validate(form);
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      const data = toData(form);
      if (productId) {
        await updateDoc(doc(db, 'products', productId), { ...data, updatedAt: serverTimestamp() });
      } else {
        await addDoc(collection(db, 'products'), { ...data, createdAt: serverTimestamp() });
      }
      onClose();
    } catch (e: any) {
      console.error(e);
      setError('Saving failed. Check that your account has the ADMIN role and the Firestore rules are deployed.');
    } finally {
      setSaving(false);
    }
  };

  const writeDescription = async () => {
    if (!form.name.trim()) return setError('Add a name first, so there is something to describe.');
    setWriting(true);
    setError('');
    try {
      const res = await api.post('/ai/generate-description', { productName: form.name, targetMarket: form.currency === 'USD' ? 'USA' : form.currency === 'INR' ? 'India' : 'UK' });
      set('description', res.data.description || '');
    } catch (e) {
      setError(apiError(e, 'The description could not be written.'));
    } finally {
      setWriting(false);
    }
  };

  const label = 'block text-xs text-gray-400 mb-1.5';

  return (
    <div className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 md:p-10">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0b0b0b] p-6 md:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-display">{productId ? 'Edit product' : 'New product'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>

        <div>
          <label className={label}>Name</label>
          <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={200} />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs text-gray-400">Description</label>
            <button type="button" onClick={writeDescription} disabled={writing} className="text-xs text-luxury-gold hover:text-white flex items-center gap-1.5 disabled:opacity-40">
              {writing ? <RefreshCcw size={12} className="animate-spin" /> : <Wand2 size={12} />} Write with AI
            </button>
          </div>
          <textarea className={cn(inputClass, 'min-h-32')} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div>
            <label className={label}>Price</label>
            <input className={inputClass} inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label className={label}>MRP (optional)</label>
            <input className={inputClass} inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} placeholder="Before discount" />
          </div>
          <div>
            <label className={label}>Currency</label>
            <select className={inputClass} value={form.currency} onChange={(e) => set('currency', e.target.value as ProductForm['currency'])}>
              <option value="INR">INR (₹)</option>
              <option value="GBP">GBP (£)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
          <div>
            <label className={label}>Stock</label>
            <input className={inputClass} inputMode="numeric" value={form.stock} onChange={(e) => set('stock', e.target.value)} placeholder="Not tracked" />
          </div>
          <div>
            <label className={label}>Category</label>
            <input className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Bags" />
          </div>
        </div>

        <div>
          <label className={label}>Images (one web address per line, first one is the main image)</label>
          <textarea className={cn(inputClass, 'min-h-24 font-mono text-xs')} value={form.images} onChange={(e) => set('images', e.target.value)} placeholder="https://..." />
          {form.images.trim() && (
            <div className="flex gap-2 mt-3 overflow-x-auto">
              {form.images.split('\n').map((u) => u.trim()).filter((u) => u.startsWith('https://')).map((u) => (
                <img key={u} src={u} alt="" className="w-16 h-16 object-cover rounded-lg border border-white/10" />
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label}>Shown in the shop?</label>
            <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value as ProductForm['status'])}>
              <option value="draft">Hidden (draft)</option>
              <option value="active">Live in the shop</option>
              <option value="out_of_stock">Live, marked sold out</option>
            </select>
          </div>
          <div>
            <label className={label}>Who sends it</label>
            <select className={inputClass} value={form.supplier} onChange={(e) => set('supplier', e.target.value as ProductForm['supplier'])}>
              <option value="Direct">I send it myself</option>
              <option value="CJ">CJ Dropshipping</option>
            </select>
          </div>
        </div>

        {form.supplier === 'CJ' && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={label}>CJ variant ID (used to place the order)</label>
              <input className={cn(inputClass, 'font-mono text-xs')} value={form.externalId} onChange={(e) => set('externalId', e.target.value)} />
            </div>
            <div>
              <label className={label}>CJ product ID</label>
              <input className={cn(inputClass, 'font-mono text-xs')} value={form.supplierId} onChange={(e) => set('supplierId', e.target.value)} />
            </div>
          </div>
        )}

        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className={cn(buttonClass, 'border border-white/10 text-gray-300 hover:bg-white/5')}>Cancel</button>
          <button onClick={save} disabled={saving} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
            {saving && <RefreshCcw size={14} className="animate-spin" />} Save product
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Products() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; form: ProductForm } | null>(null);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    return onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setProducts(list);
        setLoading(false);
      },
      () => {
        setError('Products could not be loaded.');
        setLoading(false);
      },
    );
  }, []);

  const remove = async (p: any) => {
    if (!window.confirm(`Delete "${p.name}" for good? Past orders keep their own copy of it.`)) return;
    try {
      await deleteDoc(doc(db, 'products', p.id));
    } catch {
      setError('Deleting failed. Check that your account has the ADMIN role.');
    }
  };

  const shown = products.filter((p) => !filter || p.name?.toLowerCase().includes(filter.toLowerCase()));
  const badge = (status: string) =>
    status === 'active' ? 'border-green-500/30 text-green-400' : status === 'out_of_stock' ? 'border-red-500/30 text-red-400' : 'border-white/15 text-gray-500';
  const statusText = (status: string) => (status === 'active' ? 'Live' : status === 'out_of_stock' ? 'Sold out' : 'Hidden');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <input className={cn(inputClass, 'sm:max-w-xs')} placeholder="Search products" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button onClick={() => setEditing({ id: null, form: EMPTY_FORM })} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
          <Plus size={16} /> Add product
        </button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-gray-500">Loading products...</p>
        ) : shown.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">{products.length === 0 ? 'No products yet. Add your first one to open the shop.' : 'No product matches that search.'}</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center gap-4 p-4">
                <div className="w-14 h-14 rounded-lg bg-white/5 overflow-hidden shrink-0">
                  {p.images?.[0] && <img src={p.images[0]} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white truncate">{p.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {money(Number(p.price), p.currency)} · {p.category || 'Other'} · {typeof p.stock === 'number' ? `${p.stock} in stock` : 'stock not tracked'}
                    {p.supplier === 'CJ' && ' · CJ'}
                  </div>
                </div>
                <span className={cn('hidden sm:inline-block rounded-full border px-3 py-1 text-xs', badge(p.status))}>{statusText(p.status)}</span>
                <button onClick={() => setEditing({ id: p.id, form: toForm(p) })} aria-label={`Edit ${p.name}`} className="p-2 text-gray-400 hover:text-white"><Pencil size={16} /></button>
                <button onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="p-2 text-gray-600 hover:text-red-400"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && <ProductEditor productId={editing.id} initial={editing.form} onClose={() => setEditing(null)} />}
    </div>
  );
}
