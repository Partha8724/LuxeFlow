import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Loader2, PackageOpen } from 'lucide-react';
import { cn } from '../lib/utils';
import { useProducts } from '../hooks/useProducts';
import ProductCard from '../components/ProductCard';
import { FeaturedReel } from '../components/motion/FeaturedReel';
import { ProductGridSkeleton } from '../components/Skeletons';
import { usePageMeta } from '../hooks/usePageMeta';

type Sort = 'newest' | 'price-asc' | 'price-desc' | 'name';

export default function Shop() {
  const { products, loading, error, isSample } = useProducts();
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

  const filtering = Boolean(searchTerm.trim()) || filterCategory !== 'All' || inStockOnly || sort !== 'newest';
  const featured = products.filter((p) => p.status === 'active' && p.images.length > 0).slice(0, 6);
  const chip = (active: boolean) =>
    cn(
      'px-4 py-2 text-sm whitespace-nowrap border transition-colors',
      active ? 'bg-luxury-white text-luxury-black border-luxury-white' : 'border-white/15 text-luxury-white/70 hover:text-luxury-white hover:border-white/40',
    );

  return (
    <div className="min-h-screen">
      {/* Opening */}
      <header className="relative pt-32 md:pt-40 pb-12 px-6 md:px-12 max-w-[1400px] mx-auto">
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 45% 60% at 20% 0%, rgb(255 243 214 / 0.08), transparent 70%)' }} />
        <h1 className="relative font-display font-bold text-6xl md:text-8xl tracking-[-0.04em] leading-[0.92] text-luxury-white">The collection</h1>
        <p className="relative mt-5 text-luxury-white/60 max-w-md">
          {loading ? 'Lighting the cases…' : `${products.length} ${products.length === 1 ? 'piece' : 'pieces'}, each chosen one at a time and delivered with tracking.`}
        </p>
        {isSample && (
          <p className="relative mt-6 inline-block border border-luxury-gold/30 bg-luxury-gold/5 px-4 py-3 text-sm text-luxury-white/75 max-w-xl">
            These are sample pieces that show how the store works. They are not for sale; real products appear here the moment they are published.
          </p>
        )}
      </header>

      {/* Featured row that glides sideways as you scroll */}
      {!loading && !filtering && featured.length >= 4 && <FeaturedReel products={featured} title="Featured" />}

      {/* Filters stay in reach while you browse */}
      <div className="sticky top-16 z-30 bg-luxury-black/85 backdrop-blur-xl border-y border-white/[0.06]">
        <div className="max-w-[1400px] mx-auto px-6 md:px-12 py-3 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] -mx-1 px-1 min-w-0 lg:flex-1 [mask-image:linear-gradient(to_right,black_92%,transparent)]" role="toolbar" aria-label="Filter by kind">
            {categories.map((cat) => (
              <button key={cat} onClick={() => setParam('category', cat === 'All' ? null : cat)} aria-pressed={filterCategory === cat} className={chip(filterCategory === cat)}>
                {cat}
              </button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <label className="relative sm:w-64">
              <span className="sr-only">Search the collection</span>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
              <input
                type="search"
                placeholder="Search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white/[0.04] border border-white/15 py-2 pl-10 pr-4 text-sm outline-none focus:border-luxury-gold transition-colors"
              />
            </label>
            <select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value === 'newest' ? null : e.target.value)}
              className="bg-white/[0.04] border border-white/15 py-2 px-3 text-sm outline-none focus:border-luxury-gold"
              aria-label="Sort products"
            >
              <option value="newest">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="name">Name</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-gray-300 whitespace-nowrap">
              <input type="checkbox" checked={inStockOnly} onChange={(e) => setParam('stock', e.target.checked ? '1' : null)} className="accent-[#B8995A]" />
              In stock only
            </label>
          </div>
        </div>
      </div>

      {/* Everything */}
      <section className="px-6 md:px-12 pt-14 pb-32 max-w-[1400px] mx-auto">
        {loading ? (
          <ProductGridSkeleton />
        ) : error ? (
          <p className="py-40 text-center text-gray-400">{error}</p>
        ) : products.length === 0 ? (
          <div className="py-40 flex flex-col items-center text-center gap-4 text-gray-400">
            <PackageOpen size={40} strokeWidth={1} />
            <p>New pieces are on their way. Please check back soon.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-32 text-center">
            <p className="text-gray-400">Nothing matches your search.</p>
            <button onClick={() => { setSearchTerm(''); setParams(new URLSearchParams(), { replace: true }); }} className="mt-4 text-luxury-gold underline underline-offset-4">
              Clear search and filters
            </button>
          </div>
        ) : (
          <>
            <h2 className="font-display font-bold text-3xl md:text-5xl tracking-[-0.03em] mb-3">{filterCategory === 'All' ? 'Everything' : filterCategory}</h2>
            <p className="text-sm text-gray-500 mb-12">{filtered.length} {filtered.length === 1 ? 'piece' : 'pieces'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16">
              {filtered.map((product, idx) => <ProductCard key={product.id} product={product} index={idx} />)}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
