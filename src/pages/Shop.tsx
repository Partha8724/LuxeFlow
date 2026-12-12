import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Loader2, PackageOpen } from 'lucide-react';
import { cn } from '../lib/utils';
import { useProducts } from '../hooks/useProducts';
import ProductCard from '../components/ProductCard';
import { usePageMeta } from '../hooks/usePageMeta';

type Sort = 'newest' | 'price-asc' | 'price-desc' | 'name';

export default function Shop() {
  const { products, loading, error } = useProducts();
  const [params, setParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(params.get('q') ?? '');
  const filterCategory = params.get('category') ?? 'All';
  const sort = (params.get('sort') as Sort) ?? 'newest';
  const inStockOnly = params.get('stock') === '1';

  usePageMeta('Shop the collection', 'Browse the full Luxe Doow collection and order online with secure payment.');

  // Keep the search box in the address bar so results can be shared.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (searchTerm) next.set('q', searchTerm); else next.delete('q');
      setParams(next, { replace: true });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category))).sort()], [products]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      const matchesCat = filterCategory === 'All' || p.category === filterCategory;
      const matchesStock = !inStockOnly || p.status === 'active';
      return matchesSearch && matchesCat && matchesStock;
    });
    switch (sort) {
      case 'price-asc': return [...list].sort((a, b) => a.price - b.price);
      case 'price-desc': return [...list].sort((a, b) => b.price - a.price);
      case 'name': return [...list].sort((a, b) => a.name.localeCompare(b.name));
      default: return list;
    }
  }, [products, searchTerm, filterCategory, inStockOnly, sort]);

  return (
    <div className="pt-36 px-6 md:px-12 pb-32 max-w-[1400px] mx-auto min-h-screen">
      <header className="mb-16 space-y-10">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">The collection</p>
          <h1 className="text-5xl md:text-7xl font-display font-light tracking-tight">Shop all</h1>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 lg:items-center justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setParam('category', cat === 'All' ? null : cat)}
                className={cn(
                  'px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors',
                  filterCategory === cat ? 'bg-white text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10',
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="relative sm:w-72">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
              <input
                type="search"
                placeholder="Search products"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-full bg-white/5 border border-white/10 py-2.5 pl-11 pr-4 text-sm outline-none focus:border-luxury-gold transition-colors"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value === 'newest' ? null : e.target.value)}
              className="rounded-full bg-white/5 border border-white/10 py-2.5 px-4 text-sm outline-none focus:border-luxury-gold"
              aria-label="Sort products"
            >
              <option value="newest">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="name">Name</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-gray-300 whitespace-nowrap">
              <input type="checkbox" checked={inStockOnly} onChange={(e) => setParam('stock', e.target.checked ? '1' : null)} className="accent-[#D4AF37]" />
              In stock only
            </label>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="py-40 flex justify-center text-gray-500"><Loader2 className="animate-spin" /></div>
      ) : error ? (
        <p className="py-40 text-center text-gray-400">{error}</p>
      ) : products.length === 0 ? (
        <div className="py-40 flex flex-col items-center text-center gap-4 text-gray-400">
          <PackageOpen size={40} strokeWidth={1} />
          <p>New pieces are on their way. Please check back soon.</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-32 text-center text-gray-400">Nothing matches your search. Try another word or category.</p>
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-8">{filtered.length} {filtered.length === 1 ? 'product' : 'products'}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16">
            {filtered.map((product, idx) => <ProductCard key={product.id} product={product} index={idx} />)}
          </div>
        </>
      )}
    </div>
  );
}
