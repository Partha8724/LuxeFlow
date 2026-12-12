import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Product } from '../types';

/**
 * Live product catalogue from the Firestore "products" collection.
 * Draft products are hidden from customers; the admin passes includeDrafts.
 */
export function useProducts({ includeDrafts = false }: { includeDrafts?: boolean } = {}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'products'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            name: data.name ?? '',
            description: data.description ?? '',
            price: Number(data.price) || 0,
            mrp: Number(data.mrp) > Number(data.price) ? Number(data.mrp) : undefined,
            currency: data.currency === 'USD' || data.currency === 'INR' ? data.currency : 'GBP',
            images: Array.isArray(data.images) ? data.images : [],
            category: data.category || 'Other',
            status: data.status === 'draft' ? 'draft' : data.status === 'out_of_stock' || data.stock === 0 ? 'out_of_stock' : 'active',
            supplier: data.supplier || 'Direct',
            supplierId: data.supplierId,
            externalId: data.externalId,
            stock: typeof data.stock === 'number' ? data.stock : undefined,
            createdAt: data.createdAt,
          } as Product;
        });
        const visible = includeDrafts ? list : list.filter((p) => p.status !== 'draft');
        visible.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setProducts(visible);
        setLoading(false);
      },
      (err) => {
        console.error('Product load failed', err);
        setError('We could not load the collection. Please refresh the page.');
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [includeDrafts]);

  return { products, loading, error };
}
