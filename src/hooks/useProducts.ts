import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Product } from '../types';
import { SAMPLE_PRODUCTS } from '../data/sampleProducts';

const SAMPLES: Product[] = SAMPLE_PRODUCTS.map((p) => ({ ...p, sample: true }));

/**
 * Live product catalogue from the Firestore "products" collection.
 * Draft products are hidden from customers; the admin passes includeDrafts.
 * Updates arrive in real time: a product published in the admin appears at once.
 * While the shop has no products (or the database refuses to answer), customers
 * see the built-in sample pieces instead, marked as samples, so it never looks empty.
 */
export function useProducts({ includeDrafts = false }: { includeDrafts?: boolean } = {}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSample, setIsSample] = useState(false);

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
            variants: Array.isArray(data.variants)
              ? data.variants
                  .filter((v: any) => v && typeof v.id === 'string' && typeof v.name === 'string')
                  .map((v: any) => ({
                    id: v.id,
                    name: v.name,
                    price: Number(v.price) > 0 ? Number(v.price) : undefined,
                    externalId: v.externalId || undefined,
                    stock: typeof v.stock === 'number' ? v.stock : undefined,
                  }))
              : undefined,
            tagline: typeof data.tagline === 'string' ? data.tagline : undefined,
            frames: Array.isArray(data.frames) ? data.frames.filter((u: any) => typeof u === 'string') : undefined,
            details: Array.isArray(data.details) ? data.details.filter((d: any) => d?.image && d?.title) : undefined,
            specs: Array.isArray(data.specs) ? data.specs.filter((d: any) => d?.label && d?.value) : undefined,
            createdAt: data.createdAt,
          } as Product;
        });
        const visible = includeDrafts ? list : list.filter((p) => p.status !== 'draft');
        visible.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        const useSamples = !includeDrafts && visible.length === 0;
        setProducts(useSamples ? SAMPLES : visible);
        setIsSample(useSamples);
        setError(null);
        setLoading(false);
      },
      (err) => {
        console.error('Product load failed', err);
        if (includeDrafts) {
          setError('Products could not be loaded. Check that the Firestore rules are deployed to the store database.');
        } else {
          setProducts(SAMPLES);
          setIsSample(true);
        }
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [includeDrafts]);

  return { products, loading, error, isSample };
}
