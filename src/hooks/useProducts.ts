import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Product } from '../types';

/** Live product catalogue from the Firestore "products" collection. */
export function useProducts() {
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
            currency: data.currency === 'USD' ? 'USD' : 'GBP',
            images: Array.isArray(data.images) ? data.images : [],
            category: data.category || 'Other',
            status: data.status === 'out_of_stock' || data.stock === 0 ? 'out_of_stock' : 'active',
            supplier: data.supplier || 'Direct',
            supplierId: data.supplierId,
            externalId: data.externalId,
            stock: typeof data.stock === 'number' ? data.stock : undefined,
            createdAt: data.createdAt,
          } as Product;
        });
        list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setProducts(list);
        setLoading(false);
      },
      (err) => {
        console.error('Product load failed', err);
        setError('We could not load the collection. Please refresh the page.');
        setLoading(false);
      },
    );
    return unsubscribe;
  }, []);

  return { products, loading, error };
}
