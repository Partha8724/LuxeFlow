import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot } from 'firebase/firestore';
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
                    {Array.isArray(p.variants) && p.variants.length > 0 && ` · ${p.variants.length} options`}
                    {Array.isArray(p.frames) && p.frames.length >= 8 && ' · 3D turn'}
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
