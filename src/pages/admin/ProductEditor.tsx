import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { X, RefreshCcw, Wand2, Upload, ArrowLeft, ArrowRight, Trash2, Plus, Link2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { api, apiError } from '../../lib/api';
import { uploadProductFiles, naturalSort } from '../../lib/uploads';
import { cn, formatCurrency } from '../../lib/utils';
import { CaseFace } from '../../components/motion/VitrineRing';
import type { Product } from '../../types';
import { Notice, buttonClass, inputClass } from './shared';

/* ------------------------------------------------------------------ form */

export interface VariantRow { id: string; name: string; price: string; externalId: string; stock: string }
export interface DetailRow { image: string; title: string; text: string }
export interface SpecRow { label: string; value: string }

export interface ProductForm {
  name: string;
  tagline: string;
  description: string;
  price: string;
  mrp: string;
  currency: 'GBP' | 'USD' | 'INR';
  category: string;
  images: string[];
  frames: string[];
  stock: string;
  status: 'active' | 'draft' | 'out_of_stock';
  supplier: 'Direct' | 'CJ';
  externalId: string;
  supplierId: string;
  variants: VariantRow[];
  details: DetailRow[];
  specs: SpecRow[];
  /** Private: only the store team can read these. */
  cost: string;
  shippingCost: string;
  /** What CJ lists, for reference while setting the cost (CJ prices are in US dollars). */
  supplierCostNote: string;
}

export const EMPTY_FORM: ProductForm = {
  name: '',
  tagline: '',
  description: '',
  price: '',
  mrp: '',
  currency: 'INR',
  category: '',
  images: [],
  frames: [],
  stock: '',
  status: 'draft',
  supplier: 'Direct',
  externalId: '',
  supplierId: '',
  variants: [],
  details: [],
  specs: [],
  cost: '',
  shippingCost: '',
  supplierCostNote: '',
};

const newId = () => Math.random().toString(36).slice(2, 10);
const num = (s: string) => (s.trim() === '' ? null : Number(s));

export function toForm(p: any, priv: any = {}): ProductForm {
  return {
    ...EMPTY_FORM,
    name: p.name || '',
    tagline: p.tagline || '',
    description: p.description || '',
    price: p.price != null ? String(p.price) : '',
    mrp: p.mrp != null ? String(p.mrp) : '',
    currency: p.currency === 'USD' || p.currency === 'GBP' ? p.currency : 'INR',
    category: p.category || '',
    images: Array.isArray(p.images) ? p.images : [],
    frames: Array.isArray(p.frames) ? p.frames : [],
    stock: typeof p.stock === 'number' ? String(p.stock) : '',
    status: p.status === 'active' || p.status === 'out_of_stock' ? p.status : 'draft',
    supplier: p.supplier === 'CJ' ? 'CJ' : 'Direct',
    externalId: p.externalId || '',
    supplierId: p.supplierId && p.supplierId !== 'direct' ? p.supplierId : '',
    variants: (p.variants || []).map((v: any) => ({
      id: v.id || newId(),
      name: v.name || '',
      price: v.price != null ? String(v.price) : '',
      externalId: v.externalId || '',
      stock: typeof v.stock === 'number' ? String(v.stock) : '',
    })),
    details: (p.details || []).map((d: any) => ({ image: d.image || '', title: d.title || '', text: d.text || '' })),
    specs: (p.specs || []).map((d: any) => ({ label: d.label || '', value: d.value || '' })),
    cost: priv.cost != null ? String(priv.cost) : '',
    shippingCost: priv.shippingCost != null ? String(priv.shippingCost) : '',
    supplierCostNote: priv.supplierCostNote || '',
  };
}

function validate(f: ProductForm): string | null {
  if (!f.name.trim()) return 'Give the product a name.';
  const price = Number(f.price);
  if (!Number.isFinite(price) || price <= 0) return 'Enter a price above 0.';
  if (f.mrp.trim() && (!Number.isFinite(Number(f.mrp)) || Number(f.mrp) < price)) return 'The MRP must be at least the price, or empty.';
  if (f.stock.trim() && (!Number.isInteger(Number(f.stock)) || Number(f.stock) < 0)) return 'Stock must be a whole number, or empty if you do not track it.';
  for (const [label, v] of [['Your cost', f.cost], ['Shipping cost', f.shippingCost]] as const) {
    if (v.trim() && (!Number.isFinite(Number(v)) || Number(v) < 0)) return `${label} must be a number, or empty.`;
  }
  const allImages = [...f.images, ...f.frames, ...f.details.map((d) => d.image).filter(Boolean)];
  if (allImages.some((u) => !/^https:\/\//.test(u))) return 'Every image address must start with https://';
  if (f.status === 'active' && f.images.length === 0) return 'Add at least one photo before showing the product in the shop.';
  for (const v of f.variants) {
    if (!v.name.trim()) return 'Every option needs a name, such as "Black" or "Large".';
    if (v.price.trim() && (!Number.isFinite(Number(v.price)) || Number(v.price) <= 0)) return `The price of "${v.name}" must be above 0, or empty to use the main price.`;
    if (v.stock.trim() && (!Number.isInteger(Number(v.stock)) || Number(v.stock) < 0)) return `Stock for "${v.name}" must be a whole number, or empty.`;
  }
  if (new Set(f.variants.map((v) => v.name.trim().toLowerCase())).size !== f.variants.length) return 'Two options have the same name.';
  if (f.supplier === 'CJ' && f.status === 'active') {
    if (f.variants.length === 0 && !f.externalId.trim()) return 'CJ products need the CJ variant ID so orders can be sent to CJ.';
    if (f.variants.some((v) => !v.externalId.trim() && !f.externalId.trim())) return 'Each option needs its CJ variant ID so orders can be sent to CJ.';
  }
  if (f.details.some((d) => !d.image || !d.title.trim())) return 'Each close-up needs a photo and a title.';
  if (f.specs.some((s) => !s.label.trim() || !s.value.trim())) return 'Each detail row needs a label and a value.';
  return null;
}

function toData(f: ProductForm) {
  const stock = num(f.stock);
  const price = Math.round(Number(f.price) * 100) / 100;
  return {
    name: f.name.trim().slice(0, 200),
    tagline: f.tagline.trim().slice(0, 160) || null,
    description: f.description.trim().slice(0, 5000),
    price,
    mrp: f.mrp.trim() && Number(f.mrp) > price ? Math.round(Number(f.mrp) * 100) / 100 : null,
    currency: f.currency,
    category: f.category.trim() || 'Other',
    images: f.images.slice(0, 12),
    frames: f.frames.slice(0, 120),
    stock,
    status: stock === 0 && f.status === 'active' ? 'out_of_stock' : f.status,
    supplier: f.supplier,
    supplierId: f.supplier === 'CJ' ? f.supplierId.trim() : 'direct',
    externalId: f.supplier === 'CJ' ? f.externalId.trim() || null : null,
    variants: f.variants.map((v) => ({
      id: v.id,
      name: v.name.trim().slice(0, 80),
      price: v.price.trim() ? Math.round(Number(v.price) * 100) / 100 : null,
      externalId: f.supplier === 'CJ' ? v.externalId.trim() || null : null,
      stock: num(v.stock),
    })),
    details: f.details.slice(0, 6).map((d) => ({ image: d.image, title: d.title.trim().slice(0, 80), text: d.text.trim().slice(0, 300) })),
    specs: f.specs.slice(0, 20).map((s) => ({ label: s.label.trim().slice(0, 60), value: s.value.trim().slice(0, 160) })),
  };
}

/* ----------------------------------------------------------- profit maths */

/** Payment fee estimate. Check your own Razorpay or PayPal rates; these are typical published ones. */
export function estimateFee(price: number, currency: string) {
  if (currency === 'INR') return { amount: price * 0.0236, label: 'Razorpay fee (2% + GST, estimate)' };
  if (currency === 'GBP') return { amount: price * 0.029 + 0.3, label: 'PayPal fee (2.9% + 30p, estimate)' };
  return { amount: price * 0.0349 + 0.49, label: 'PayPal fee (3.49% + 49¢, estimate)' };
}

/* --------------------------------------------------------------- pieces */

const label = 'block text-xs text-gray-400 mb-1.5';

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border border-white/10 bg-graphite-2 p-5 md:p-6 space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h4 className="font-display font-semibold text-lg">{title}</h4>
        {note && <span className="text-xs text-gray-500 text-right">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function PhotoStrip({ urls, onChange }: { urls: string[]; onChange: (next: string[]) => void }) {
  const move = (i: number, d: number) => {
    const next = [...urls];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  if (urls.length === 0) return <p className="text-sm text-gray-500">No photos yet.</p>;
  return (
    <ul className="flex gap-3 overflow-x-auto pb-1">
      {urls.map((u, i) => (
        <li key={u + i} className="shrink-0 w-28">
          <div className="relative w-28 h-28 border border-white/10 bg-black">
            <img src={u} alt="" className="w-full h-full object-cover" />
            {i === 0 && <span className="absolute top-1 left-1 bg-black/70 text-[10px] px-1.5 py-0.5">Main</span>}
          </div>
          <div className="flex justify-between mt-1 text-gray-400">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move left" className="p-1 hover:text-white disabled:opacity-30"><ArrowLeft size={14} /></button>
            <button type="button" onClick={() => onChange(urls.filter((_, k) => k !== i))} aria-label="Remove photo" className="p-1 hover:text-red-400"><Trash2 size={14} /></button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === urls.length - 1} aria-label="Move right" className="p-1 hover:text-white disabled:opacity-30"><ArrowRight size={14} /></button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function UploadButton({ label: text, multiple = true, busy, onFiles }: { label: string; multiple?: boolean; busy?: boolean; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files: File[] = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5 disabled:opacity-40')}>
        {busy ? <RefreshCcw size={14} className="animate-spin" /> : <Upload size={14} />} {text}
      </button>
    </>
  );
}

function UrlAdder({ onAdd }: { onAdd: (url: string) => void }) {
  const [url, setUrl] = useState('');
  return (
    <div className="flex gap-2">
      <input className={cn(inputClass, 'font-mono text-xs')} placeholder="Or paste an image address (https://...)" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button
        type="button"
        onClick={() => {
          const u = url.trim();
          if (/^https:\/\//.test(u)) { onAdd(u); setUrl(''); }
        }}
        className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5 shrink-0')}
      >
        <Link2 size={14} /> Add
      </button>
    </div>
  );
}

/** Drag across to scrub through the uploaded turn frames. */
function FramePreview({ frames }: { frames: string[] }) {
  const [i, setI] = useState(0);
  if (frames.length === 0) return null;
  return (
    <div className="flex items-center gap-4">
      <img src={frames[Math.min(i, frames.length - 1)]} alt="" className="w-28 h-28 object-cover border border-white/10" />
      <div className="flex-1">
        <input type="range" min={0} max={frames.length - 1} value={Math.min(i, frames.length - 1)} onChange={(e) => setI(Number(e.target.value))} className="w-full accent-[#B8995A]" aria-label="Preview the turn" />
        <p className="text-xs text-gray-500 mt-1">Frame {Math.min(i, frames.length - 1) + 1} of {frames.length}. Drag to check the turn is smooth.</p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- editor */

export function ProductEditor({ productId, initial, onClose }: { productId: string | null; initial: ProductForm; onClose: () => void }) {
  // New products get their id now, so photos can be uploaded before the first save.
  const id = useMemo(() => productId ?? doc(collection(db, 'products')).id, [productId]);
  const [form, setForm] = useState<ProductForm>(initial);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [cjPid, setCjPid] = useState(initial.supplierId);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Private costs live in their own admin-only document.
  useEffect(() => {
    if (!productId) return;
    getDoc(doc(db, 'product_private', productId))
      .then((snap) => {
        const p = snap.data();
        if (p) setForm((f) => ({ ...f, cost: p.cost != null ? String(p.cost) : '', shippingCost: p.shippingCost != null ? String(p.shippingCost) : '', supplierCostNote: p.supplierCostNote || '' }));
      })
      .catch(() => {});
  }, [productId]);

  const upload = async (folder: 'photos' | 'frames' | 'details', files: File[]) => {
    setUploading(folder);
    setError('');
    try {
      const ordered = folder === 'frames' ? naturalSort(files) : files;
      const urls = await uploadProductFiles(id, folder, ordered, (done, total) => setUploading(`${folder} ${done}/${total}`));
      return urls;
    } catch (e: any) {
      console.error(e);
      setError(
        e?.code === 'storage/unauthorized'
          ? 'Upload refused. Close the Studio and open it again so your account gets upload access, and check that the Storage rules are deployed.'
          : e?.message || 'Upload failed. You can paste image addresses instead.',
      );
      return [];
    } finally {
      setUploading(null);
    }
  };

  const importFromCj = async () => {
    if (!cjPid.trim()) return setError('Paste the CJ product ID first (it is in the CJ product page address).');
    setImporting(true);
    setError('');
    try {
      const p = (await api.post('/supplier/cj/product', { pid: cjPid.trim() })).data;
      const variants: any[] = p.variants || [];
      const costs = variants.map((v) => v.cost).filter((c: any) => typeof c === 'number');
      setForm((f) => ({
        ...f,
        supplier: 'CJ',
        supplierId: p.pid || cjPid.trim(),
        name: f.name || p.name || '',
        description: f.description || (p.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 5000),
        images: f.images.length ? f.images : (p.images || []).filter((u: string) => typeof u === 'string' && u.startsWith('https://')),
        externalId: variants.length === 1 ? variants[0].vid : f.externalId,
        variants: variants.length > 1
          ? variants.map((v) => ({ id: newId(), name: String(v.name || v.vid).slice(0, 80), price: '', externalId: v.vid, stock: '' }))
          : f.variants,
        supplierCostNote: costs.length ? `CJ lists ${costs.length > 1 ? `$${Math.min(...costs)} to $${Math.max(...costs)}` : `$${costs[0]}`} per unit (US dollars).` : f.supplierCostNote,
      }));
    } catch (e) {
      setError(apiError(e, 'That product could not be loaded from CJ. Check the ID and that CJ is connected under Dropshipping.'));
    } finally {
      setImporting(false);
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

  const save = async (statusOverride?: ProductForm['status']) => {
    const next = statusOverride ? { ...form, status: statusOverride } : form;
    const problem = validate(next);
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      const data = toData(next);
      await setDoc(doc(db, 'products', id), { ...data, updatedAt: serverTimestamp(), ...(productId ? {} : { createdAt: serverTimestamp() }) }, { merge: true });
      await setDoc(doc(db, 'product_private', id), {
        cost: num(next.cost),
        shippingCost: num(next.shippingCost),
        supplierCostNote: next.supplierCostNote || null,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      onClose();
    } catch (e: any) {
      console.error(e);
      setError('Saving failed. Check that your account has the ADMIN role and the Firestore rules are deployed.');
    } finally {
      setSaving(false);
    }
  };

  // Live numbers for the price panel.
  const price = Number(form.price) || 0;
  const cost = Number(form.cost) || 0;
  const shipping = Number(form.shippingCost) || 0;
  const fee = estimateFee(price, form.currency);
  const keep = price - cost - shipping - fee.amount;
  const preview: Product = {
    id,
    name: form.name || 'Product name',
    description: form.description,
    price,
    currency: form.currency,
    images: form.images,
    category: form.category || 'Other',
    status: form.status,
    supplier: form.supplier,
  };

  const setRow = <K extends 'variants' | 'details' | 'specs'>(key: K, i: number, patch: Partial<ProductForm[K][number]>) =>
    setForm((f) => ({ ...f, [key]: (f[key] as any[]).map((r, k) => (k === i ? { ...r, ...patch } : r)) }));
  const removeRow = (key: 'variants' | 'details' | 'specs', i: number) => setForm((f) => ({ ...f, [key]: (f[key] as any[]).filter((_, k) => k !== i) }));

  return (
    <div className="fixed inset-0 z-[300] bg-luxury-black/95 backdrop-blur-sm overflow-y-auto" role="dialog" aria-modal="true" aria-label={productId ? 'Edit product' : 'Add a product'}>
      <div className="max-w-[1240px] mx-auto px-4 md:px-10 py-8">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8 sticky top-0 z-10 bg-luxury-black/95 py-4 border-b border-white/10">
          <div>
            <p className="text-xs text-gray-500">Products / {productId ? 'Edit' : 'New product'}</p>
            <h3 className="text-2xl md:text-3xl font-display font-semibold">{productId ? form.name || 'Edit product' : 'Add a product'}</h3>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onClose} className={cn(buttonClass, 'text-gray-400 hover:text-white')}><X size={16} /> Close</button>
            <button onClick={() => save('draft')} disabled={saving} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5')}>Save draft</button>
            <button onClick={() => save('active')} disabled={saving} className={cn(buttonClass, 'bg-luxury-white text-luxury-black hover:bg-luxury-gold')}>
              {saving && <RefreshCcw size={14} className="animate-spin" />} Publish
            </button>
          </div>
        </div>

        {error && <div className="mb-6"><Notice tone="error">{error}</Notice></div>}

        <div className="grid lg:grid-cols-[1fr_380px] gap-8 items-start">
          <div className="space-y-6">
            {/* Source */}
            <Section title="Source" note={form.supplier === 'CJ' ? 'Sent by CJ Dropshipping' : 'You send it yourself'}>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Who sends it</label>
                  <select className={inputClass} value={form.supplier} onChange={(e) => set('supplier', e.target.value as ProductForm['supplier'])}>
                    <option value="Direct">I send it myself</option>
                    <option value="CJ">CJ Dropshipping</option>
                  </select>
                </div>
                {form.supplier === 'CJ' && (
                  <div>
                    <label className={label}>CJ product ID</label>
                    <div className="flex gap-2">
                      <input className={cn(inputClass, 'font-mono text-xs')} value={cjPid} onChange={(e) => setCjPid(e.target.value)} placeholder="e.g. 1600..." />
                      <button type="button" onClick={importFromCj} disabled={importing} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5 shrink-0')}>
                        {importing && <RefreshCcw size={14} className="animate-spin" />} Import
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {form.supplier === 'CJ' && (
                <p className="text-xs text-gray-500">Import fills in the name, description, photos and every option with its CJ variant ID. Anything you have already typed is kept.</p>
              )}
              {form.supplier === 'CJ' && form.variants.length === 0 && (
                <div>
                  <label className={label}>CJ variant ID (used to place the order)</label>
                  <input className={cn(inputClass, 'font-mono text-xs')} value={form.externalId} onChange={(e) => set('externalId', e.target.value)} />
                </div>
              )}
            </Section>

            {/* Story */}
            <Section title="Name and story">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Name customers see</label>
                  <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={200} />
                </div>
                <div>
                  <label className={label}>Category</label>
                  <input className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Watches" maxLength={60} />
                </div>
              </div>
              <div>
                <label className={label}>One line under the name (optional)</label>
                <input className={inputClass} value={form.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={160} placeholder="e.g. Quiet enough for every day, sharp enough for the evening." />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-gray-400">Story</label>
                  <button type="button" onClick={writeDescription} disabled={writing} className="text-xs text-luxury-accent hover:text-white flex items-center gap-1.5 disabled:opacity-40">
                    {writing ? <RefreshCcw size={12} className="animate-spin" /> : <Wand2 size={12} />} Rewrite with AI
                  </button>
                </div>
                <textarea className={cn(inputClass, 'min-h-32')} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} />
              </div>
            </Section>

            {/* Price */}
            <Section title="Price and profit" note="Your costs are private to the store team">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className={label}>Your price</label>
                  <input className={inputClass} inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value)} placeholder="0" />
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
                  <label className={label}>Your cost per unit</label>
                  <input className={inputClass} inputMode="decimal" value={form.cost} onChange={(e) => set('cost', e.target.value)} placeholder={`In ${form.currency}`} />
                </div>
                <div>
                  <label className={label}>Shipping cost per unit</label>
                  <input className={inputClass} inputMode="decimal" value={form.shippingCost} onChange={(e) => set('shippingCost', e.target.value)} placeholder={`In ${form.currency}`} />
                </div>
              </div>
              {form.supplierCostNote && <p className="text-xs text-gray-500">{form.supplierCostNote} Convert to {form.currency} before entering your cost.</p>}
              <dl className="text-sm divide-y divide-white/5 border-t border-white/10">
                {[
                  ['Price', price],
                  ['Your cost', -cost],
                  ['Shipping', -shipping],
                  [fee.label, -fee.amount],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between py-2 text-gray-400">
                    <dt>{k}</dt>
                    <dd>{formatCurrency(Math.round((v as number) * 100) / 100, form.currency)}</dd>
                  </div>
                ))}
                <div className="flex justify-between py-3 text-white">
                  <dt>You keep per sale</dt>
                  <dd className={keep < 0 ? 'text-red-400' : 'text-luxury-gold'}>
                    {formatCurrency(Math.round(keep * 100) / 100, form.currency)}{price > 0 ? ` (${Math.round((keep / price) * 100)}%)` : ''}
                  </dd>
                </div>
              </dl>
            </Section>

            {/* Options */}
            <Section title="Options" note="Sizes, colours or finishes. Leave empty for one version.">
              {form.variants.length > 0 && (
                <div className="space-y-3">
                  <div className="hidden md:grid grid-cols-[1.4fr_0.8fr_1.2fr_0.7fr_auto] gap-3 text-xs text-gray-500">
                    <span>Name</span><span>Price (optional)</span><span>{form.supplier === 'CJ' ? 'CJ variant ID' : ''}</span><span>Stock</span><span />
                  </div>
                  {form.variants.map((v, i) => (
                    <div key={v.id} className="grid grid-cols-2 md:grid-cols-[1.4fr_0.8fr_1.2fr_0.7fr_auto] gap-3 items-center">
                      <input className={inputClass} aria-label="Option name" value={v.name} onChange={(e) => setRow('variants', i, { name: e.target.value })} placeholder="e.g. Black" />
                      <input className={inputClass} aria-label="Option price" inputMode="decimal" value={v.price} onChange={(e) => setRow('variants', i, { price: e.target.value })} placeholder={form.price || 'Main price'} />
                      {form.supplier === 'CJ' ? (
                        <input className={cn(inputClass, 'font-mono text-xs')} aria-label="CJ variant ID" value={v.externalId} onChange={(e) => setRow('variants', i, { externalId: e.target.value })} />
                      ) : <span className="hidden md:block" />}
                      <input className={inputClass} aria-label="Option stock" inputMode="numeric" value={v.stock} onChange={(e) => setRow('variants', i, { stock: e.target.value })} placeholder="—" />
                      <button type="button" onClick={() => removeRow('variants', i)} aria-label={`Remove ${v.name || 'option'}`} className="p-2 text-gray-500 hover:text-red-400 justify-self-end"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => set('variants', [...form.variants, { id: newId(), name: '', price: '', externalId: '', stock: '' }])} className="text-sm text-luxury-accent hover:text-white inline-flex items-center gap-1.5">
                <Plus size={14} /> Add an option
              </button>
            </Section>

            {/* Photos */}
            <Section title="Photos" note="The first photo is the main one">
              <PhotoStrip urls={form.images} onChange={(next) => set('images', next)} />
              <div className="flex flex-wrap gap-3 items-center">
                <UploadButton label={uploading?.startsWith('photos') ? `Uploading ${uploading.split(' ')[1]}` : 'Upload photos'} busy={!!uploading} onFiles={async (files) => {
                  const urls = await upload('photos', files);
                  if (urls.length) setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
                }} />
              </div>
              <UrlAdder onAdd={(u) => set('images', [...form.images, u])} />
              <p className="text-xs text-gray-500">Photos on a plain dark background look best in the glass cases.</p>
            </Section>

            {/* 3D frames */}
            <Section title="Turn on scroll (optional)" note={form.frames.length ? `${form.frames.length} frames` : 'No frames'}>
              <p className="text-sm text-gray-400">
                Upload a full turn of the product: 24 to 72 photos taken all the way round, all the same size, numbered in order
                (frame-01, frame-02 …). The product page then turns the piece as the customer scrolls. With fewer than 8 frames the page shows the photos instead.
              </p>
              <FramePreview frames={form.frames} />
              <div className="flex flex-wrap gap-3">
                <UploadButton label={uploading?.startsWith('frames') ? `Uploading ${uploading.split(' ')[1]}` : form.frames.length ? 'Replace frames' : 'Upload frames'} busy={!!uploading} onFiles={async (files) => {
                  const urls = await upload('frames', files);
                  if (urls.length) set('frames', urls);
                }} />
                {form.frames.length > 0 && (
                  <button type="button" onClick={() => set('frames', [])} className={cn(buttonClass, 'text-gray-400 hover:text-red-400')}><Trash2 size={14} /> Remove frames</button>
                )}
              </div>
            </Section>

            {/* Close-ups */}
            <Section title="Close-ups" note="Up to 6, shown under the turn">
              {form.details.map((d, i) => (
                <div key={i} className="grid grid-cols-[96px_1fr_auto] gap-4 items-start">
                  <div className="w-24 h-24 border border-white/10 bg-black flex items-center justify-center overflow-hidden">
                    {d.image ? <img src={d.image} alt="" className="w-full h-full object-cover" /> : <span className="text-xs text-gray-600">No photo</span>}
                  </div>
                  <div className="space-y-2">
                    <input className={inputClass} aria-label="Close-up title" value={d.title} onChange={(e) => setRow('details', i, { title: e.target.value })} placeholder="e.g. Hand-stitched strap" maxLength={80} />
                    <input className={inputClass} aria-label="Close-up caption" value={d.text} onChange={(e) => setRow('details', i, { text: e.target.value })} placeholder="One line about it" maxLength={300} />
                    <div className="flex flex-wrap gap-2 items-center">
                      <select className={cn(inputClass, 'max-w-56 text-xs')} value="" onChange={(e) => e.target.value && setRow('details', i, { image: e.target.value })} aria-label="Use one of the product photos">
                        <option value="">Use a product photo…</option>
                        {form.images.map((u, k) => <option key={u} value={u}>Photo {k + 1}</option>)}
                      </select>
                      <UploadButton label="Upload" multiple={false} busy={!!uploading} onFiles={async (files) => {
                        const [u] = await upload('details', files);
                        if (u) setRow('details', i, { image: u });
                      }} />
                    </div>
                  </div>
                  <button type="button" onClick={() => removeRow('details', i)} aria-label="Remove close-up" className="p-2 text-gray-500 hover:text-red-400"><Trash2 size={16} /></button>
                </div>
              ))}
              {form.details.length < 6 && (
                <button type="button" onClick={() => set('details', [...form.details, { image: form.images[form.details.length + 1] || '', title: '', text: '' }])} className="text-sm text-luxury-accent hover:text-white inline-flex items-center gap-1.5">
                  <Plus size={14} /> Add a close-up
                </button>
              )}
            </Section>

            {/* Specs */}
            <Section title="Details table" note="Size, materials, what's in the box">
              {form.specs.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_1.6fr_auto] gap-3">
                  <input className={inputClass} aria-label="Detail label" value={s.label} onChange={(e) => setRow('specs', i, { label: e.target.value })} placeholder="e.g. Material" maxLength={60} />
                  <input className={inputClass} aria-label="Detail value" value={s.value} onChange={(e) => setRow('specs', i, { value: e.target.value })} placeholder="e.g. Full-grain leather" maxLength={160} />
                  <button type="button" onClick={() => removeRow('specs', i)} aria-label="Remove row" className="p-2 text-gray-500 hover:text-red-400"><Trash2 size={16} /></button>
                </div>
              ))}
              <button type="button" onClick={() => set('specs', [...form.specs, { label: '', value: '' }])} className="text-sm text-luxury-accent hover:text-white inline-flex items-center gap-1.5">
                <Plus size={14} /> Add a row
              </button>
            </Section>
          </div>

          {/* Live preview */}
          <aside className="lg:sticky lg:top-32 space-y-4">
            <p className="text-xs text-gray-400">Live preview</p>
            {form.images[0] ? (
              <CaseFace product={preview} reflect={false} />
            ) : (
              <div className="vitrine aspect-[4/5] flex items-center justify-center text-sm text-gray-500 text-center px-8">Add a photo to see it in its case.</div>
            )}
            <div>
              <p className="font-display font-semibold text-xl">{preview.name}</p>
              {form.tagline && <p className="text-sm text-gray-400 mt-1">{form.tagline}</p>}
              <p className="text-gray-300 mt-2">{price > 0 ? formatCurrency(price, form.currency) : '—'}</p>
            </div>
            <div className="space-y-2">
              <label className={label}>Shown in the shop?</label>
              <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value as ProductForm['status'])}>
                <option value="draft">Hidden (draft)</option>
                <option value="active">Live in the shop</option>
                <option value="out_of_stock">Live, marked sold out</option>
              </select>
              <p className="flex items-center gap-2 text-xs text-gray-400">
                <span className={cn('w-2 h-2 rounded-full', form.status === 'draft' ? 'bg-luxury-gold' : form.status === 'active' ? 'bg-green-400' : 'bg-red-400')} />
                {form.status === 'draft' ? 'Draft: customers cannot see it.' : form.status === 'active' ? 'Live: customers can buy it.' : 'Live, but sold out.'}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
