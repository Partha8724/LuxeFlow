import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Heart, Loader2, Star, Truck, RotateCcw, ShieldCheck, ArrowLeft } from 'lucide-react';
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useProducts } from '../hooks/useProducts';
import { usePageMeta } from '../hooks/usePageMeta';
import { useCart } from '../contexts/CartContext';
import { useWishlist } from '../contexts/WishlistContext';
import { useAuth } from '../contexts/AuthContext';
import { cn, formatCurrency, discountPercent } from '../lib/utils';
import ProductCard from '../components/ProductCard';

interface Review {
  id: string;
  rating: number;
  text: string;
  name: string;
  createdAt?: { seconds: number };
}

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-luxury-gold text-luxury-gold' : 'text-gray-600'} />
      ))}
    </span>
  );
}

function Reviews({ productId }: { productId: string }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'products', productId, 'reviews'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => setReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))), () => setReviews([]));
  }, [productId]);

  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const mine = user ? reviews.find((r) => r.id === user.uid) : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      // One review per customer per product: the document id is their user id.
      await setDoc(doc(db, 'products', productId, 'reviews', user.uid), {
        rating,
        text: text.trim().slice(0, 1000),
        name: user.displayName || user.email?.split('@')[0] || 'Customer',
        createdAt: serverTimestamp(),
      });
      setText('');
      setMessage('Thank you, your review is posted.');
    } catch (err) {
      console.error(err);
      setMessage('We could not post your review. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-32 max-w-3xl">
      <div className="flex items-baseline gap-4 mb-10">
        <h2 className="text-3xl font-display font-light">Reviews</h2>
        {reviews.length > 0 && (
          <span className="flex items-center gap-2 text-sm text-gray-400"><Stars value={average} /> {average.toFixed(1)} from {reviews.length}</span>
        )}
      </div>

      {user ? (
        <form onSubmit={submit} className="mb-12 rounded-2xl border border-white/10 bg-white/[0.02] p-6 space-y-4">
          <p className="text-sm text-gray-300">{mine ? 'Update your review' : 'Write a review'}</p>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button type="button" key={i} onClick={() => setRating(i)} aria-label={`${i} stars`}>
                <Star size={22} className={i <= rating ? 'fill-luxury-gold text-luxury-gold' : 'text-gray-600'} />
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="What did you think?"
            className="w-full rounded-xl bg-white/[0.03] border border-white/10 p-4 text-sm outline-none focus:border-luxury-gold"
          />
          <div className="flex items-center gap-4">
            <button disabled={saving || !text.trim()} className="rounded-full bg-white text-black px-6 py-2.5 text-sm font-medium disabled:opacity-40 hover:bg-luxury-gold hover:text-white transition-colors">
              {saving ? 'Posting…' : 'Post review'}
            </button>
            {message && <span className="text-sm text-gray-400">{message}</span>}
          </div>
        </form>
      ) : (
        <p className="mb-12 text-sm text-gray-400"><Link to="/auth" className="underline underline-offset-4 hover:text-white">Sign in</Link> to write a review.</p>
      )}

      {reviews.length === 0 ? (
        <p className="text-gray-500 text-sm">No reviews yet.</p>
      ) : (
        <ul className="space-y-8">
          {reviews.map((r) => (
            <li key={r.id} className="border-b border-white/5 pb-8">
              <div className="flex items-center gap-3 mb-3">
                <Stars value={r.rating} />
                <span className="text-sm text-white">{r.name}</span>
                {r.createdAt && <span className="text-xs text-gray-500">{new Date(r.createdAt.seconds * 1000).toLocaleDateString()}</span>}
              </div>
              <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-line">{r.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const { products, loading } = useProducts();
  const { addToCart } = useCart();
  const wishlist = useWishlist();
  const [activeImage, setActiveImage] = useState(0);

  const product = products.find((p) => p.id === id);
  const related = useMemo(
    () => (product ? products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 3) : []),
    [products, product],
  );

  usePageMeta(product?.name ?? 'Product', product?.description?.slice(0, 155));
  useEffect(() => setActiveImage(0), [id]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-500"><Loader2 className="animate-spin" /></div>;

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 text-center px-6">
        <p className="text-gray-400">This product isn't available any more.</p>
        <Link to="/shop" className="rounded-full border border-white/15 px-8 py-3 text-sm hover:bg-white hover:text-black transition-colors">Back to the shop</Link>
      </div>
    );
  }

  const soldOut = product.status === 'out_of_stock';
  const saved = wishlist.has(product.id);

  return (
    <div className="pt-32 px-6 md:px-12 pb-32 max-w-[1400px] mx-auto">
      <Link to="/shop" className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-10"><ArrowLeft size={14} /> Shop</Link>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-12 lg:gap-20">
        <div className="space-y-4">
          <motion.div key={activeImage} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className="aspect-square rounded-3xl overflow-hidden bg-[#111]">
            {product.images[activeImage] && <img src={product.images[activeImage]} alt={product.name} className="w-full h-full object-cover" />}
          </motion.div>
          {product.images.length > 1 && (
            <div className="flex gap-3">
              {product.images.map((img, i) => (
                <button key={img + i} onClick={() => setActiveImage(i)} className={cn('w-20 h-20 rounded-xl overflow-hidden border-2 transition-colors', i === activeImage ? 'border-luxury-gold' : 'border-transparent opacity-60 hover:opacity-100')}>
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:pt-6">
          <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">{product.category}</p>
          <h1 className="text-4xl md:text-6xl font-display font-light tracking-tight mb-6">{product.name}</h1>
          <div className="mb-8">
            <p className="text-2xl text-white">
              {formatCurrency(product.price, product.currency)}
              {discountPercent(product.price, product.mrp) > 0 && (
                <span className="ml-3 text-base text-gray-500">
                  MRP <s>{formatCurrency(product.mrp!, product.currency)}</s> <span className="text-luxury-gold">{discountPercent(product.price, product.mrp)}% off</span>
                </span>
              )}
            </p>
            {product.currency === 'INR' && <p className="text-xs text-gray-500 mt-1">Inclusive of all taxes</p>}
          </div>
          <p className="text-gray-400 leading-relaxed mb-10 whitespace-pre-line">{product.description}</p>

          {typeof product.stock === 'number' && product.stock > 0 && product.stock <= 5 && (
            <p className="text-sm text-amber-300 mb-6">Only {product.stock} left in stock.</p>
          )}

          <div className="flex gap-3 mb-10">
            <button
              disabled={soldOut}
              onClick={() => addToCart(product)}
              className="flex-1 rounded-full bg-white text-black py-4 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-black"
            >
              {soldOut ? 'Sold out' : 'Add to bag'}
            </button>
            <button
              onClick={() => wishlist.toggle(product.id)}
              aria-label={saved ? 'Remove from saved items' : 'Save for later'}
              className="w-14 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <Heart size={18} className={saved ? 'fill-luxury-gold text-luxury-gold' : ''} />
            </button>
          </div>

          <ul className="space-y-4 text-sm text-gray-400 border-t border-white/10 pt-8">
            <li className="flex items-center gap-3"><Truck size={16} className="text-luxury-gold" /> Delivery included in the price.</li>
            <li className="flex items-center gap-3"><RotateCcw size={16} className="text-luxury-gold" /> Questions about an order? Message us from your account.</li>
            <li className="flex items-center gap-3"><ShieldCheck size={16} className="text-luxury-gold" /> Secure payment by PayPal or card.</li>
          </ul>
        </div>
      </div>

      <Reviews productId={product.id} />

      {related.length > 0 && (
        <section className="mt-32">
          <h2 className="text-3xl font-display font-light mb-10">You may also like</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {related.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        </section>
      )}
    </div>
  );
}
