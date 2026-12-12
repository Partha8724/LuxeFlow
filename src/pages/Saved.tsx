import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Loader2 } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { useWishlist } from '../contexts/WishlistContext';
import ProductCard from '../components/ProductCard';
import { usePageMeta } from '../hooks/usePageMeta';

export default function Saved() {
  const { products, loading } = useProducts();
  const { ids } = useWishlist();
  const saved = products.filter((p) => ids.includes(p.id));

  usePageMeta('Saved items');

  return (
    <div className="pt-36 px-6 md:px-12 pb-32 max-w-[1400px] mx-auto min-h-screen">
      <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">Your favourites</p>
      <h1 className="text-5xl md:text-7xl font-display font-light tracking-tight mb-16">Saved items</h1>
      {loading ? (
        <div className="py-32 flex justify-center text-gray-500"><Loader2 className="animate-spin" /></div>
      ) : saved.length === 0 ? (
        <div className="py-32 text-center space-y-6 text-gray-400">
          <Heart size={40} strokeWidth={1} className="mx-auto" />
          <p>Tap the heart on any product to save it here.</p>
          <Link to="/shop" className="inline-block rounded-full border border-white/15 px-8 py-3 text-sm hover:bg-white hover:text-black transition-colors">Browse the collection</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16">
          {saved.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
        </div>
      )}
    </div>
  );
}
