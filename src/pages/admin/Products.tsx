import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { SAMPLE_PRODUCTS } from '../../data/sampleProducts';
import { EMPTY_FORM, ProductEditor, toForm, type ProductForm } from './ProductEditor';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass, money } from './shared';

export { EMPTY_FORM, ProductEditor, toForm } from './ProductEditor';
export type { ProductForm } from './ProductEditor';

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
      await deleteDoc(doc(db, 'product_private', p.id)).catch(() => {});
    } catch {
      setError('Deleting failed. Check that your account has the ADMIN role.');
    }
  };

  const [seeding, setSeeding] = useState<string | null>(null);
  const [showStarter, setShowStarter] = useState(false);
  const inShop = new Set(products.map((p) => p.id));
  const missing = SAMPLE_PRODUCTS.filter((p) => !inShop.has(p.id));

  // Copies starter products into the shop as real, buyable products.
  // Products already in the shop are skipped, so nothing is overwritten.
  const addStarter = async (list: typeof SAMPLE_PRODUCTS, key: string) => {
    const toAdd = list.filter((p) => !inShop.has(p.id));
    if (toAdd.length === 0) return;
    setSeeding(key);
    setError('');
    try {
      const batch = writeBatch(db);
      toAdd.forEach((p) => {
        const { id, sample, ...rest } = p as any;
        // Firestore refuses undefined values, so drop empty fields first.
        const data = JSON.parse(JSON.stringify(rest));
        batch.set(doc(db, 'products', id), { ...data, stock: null, supplierId: 'direct', externalId: null, createdAt: serverTimestamp(), sortHint: SAMPLE_PRODUCTS.indexOf(p) });
      });
      await batch.commit();
    } catch (e) {
      console.error(e);
      setError('The products could not be added. Check that your account has the ADMIN role and the Firestore rules are deployed to the store database.');
    } finally {
      setSeeding(null);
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
          products.length === 0 ? (
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-300">No products yet. Add your own, or start with {SAMPLE_PRODUCTS.length} starter products you can edit, re-price or delete.</p>
              <button onClick={() => addStarter(SAMPLE_PRODUCTS, 'all')} disabled={!!seeding} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5')}>
                {seeding === 'all' ? 'Adding…' : `Add all ${SAMPLE_PRODUCTS.length} starter products to my shop`}
              </button>
              <p className="text-xs text-gray-500">They go live at once, priced in rupees, sent by you. Replace the photos and text before you take real orders.</p>
            </div>
          ) : (
            <p className="p-6 text-sm text-gray-500">No product matches that search.</p>
          )
        ) : (
          <ul className="divide-y divide-white/5">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center gap-4 p-4">
                <div className="w-14 h-14 bg-white/5 overflow-hidden shrink-0">
                  {p.images?.[0] && <img src={p.images[0]} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white truncate">{p.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {money(Number(p.price), p.currency)} · {p.category || 'Other'} · {typeof p.stock === 'number' ? `${p.stock} in stock` : 'stock not tracked'}
                    {p.supplier === 'CJ' && ' · CJ'}
                    {Array.isArray(p.variants) && p.variants.length > 0 && ` · ${p.variants.length} options`}
                    {Array.isArray(p.frames) && p.frames.length >= 8 && ' · 3D turn'}
                  </div>
                </div>
                <span className={cn('hidden sm:inline-block border px-3 py-1 text-xs', badge(p.status))}>{statusText(p.status)}</span>
                <button onClick={() => setEditing({ id: p.id, form: toForm(p) })} aria-label={`Edit ${p.name}`} className="p-2 text-gray-400 hover:text-white"><Pencil size={16} /></button>
                <button onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="p-2 text-gray-600 hover:text-red-400"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!loading && products.length > 0 && (
        <Card className="p-0">
          <button onClick={() => setShowStarter((v) => !v)} aria-expanded={showStarter} className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-white/[0.03]">
            <span>
              <span className="block text-sm text-white">Starter catalogue</span>
              <span className="block text-xs text-gray-500 mt-0.5">
                {missing.length === 0 ? `All ${SAMPLE_PRODUCTS.length} starter products are in your shop.` : `${SAMPLE_PRODUCTS.length - missing.length} of ${SAMPLE_PRODUCTS.length} in your shop. Add the rest with one click.`}
              </span>
            </span>
            <span className="text-xs text-gray-400">{showStarter ? 'Hide' : 'Show'}</span>
          </button>
          {showStarter && (
            <div className="border-t border-white/5">
              {missing.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 p-4 border-b border-white/5">
                  <button onClick={() => addStarter(missing, 'all')} disabled={!!seeding} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
                    {seeding === 'all' ? 'Adding…' : `Add the ${missing.length} missing products`}
                  </button>
                  <span className="text-xs text-gray-500">They go live at once. Replace the photos and text before you take real orders.</span>
                </div>
              )}
              <ul className="divide-y divide-white/5">
                {SAMPLE_PRODUCTS.map((p) => {
                  const added = inShop.has(p.id);
                  return (
                    <li key={p.id} className="flex items-center gap-4 px-4 py-3">
                      <div className="w-10 h-10 bg-white/5 overflow-hidden shrink-0">
                        <img src={p.images[0]} alt="" loading="lazy" className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-white truncate">{p.name}</div>
                        <div className="text-xs text-gray-500">{money(p.price, p.currency)} · {p.category}</div>
                      </div>
                      {added ? (
                        <span className="text-xs text-green-400">In your shop</span>
                      ) : (
                        <button onClick={() => addStarter([p], p.id)} disabled={!!seeding} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5 py-2')}>
                          {seeding === p.id ? 'Adding…' : 'Add'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Card>
      )}

      {editing && <ProductEditor productId={editing.id} initial={editing.form} onClose={() => setEditing(null)} />}
    </div>
  );
}
