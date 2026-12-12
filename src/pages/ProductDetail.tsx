import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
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
import { TiltCard } from '../components/motion/TiltCard';
import { TurnScene } from '../components/motion/TurnScene';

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
    <section className="mt-8 max-w-3xl">
      <div className="flex items-baseline gap-4 mb-10">
        <h2 className="text-3xl md:text-4xl font-display font-bold tracking-[-0.03em]">Reviews</h2>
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

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export default function ProductDetail() {
  const { id } = useParams();
  const { products, loading } = useProducts();
  const { addToCart } = useCart();
  const wishlist = useWishlist();
  const reduce = useReducedMotion();
  const wide = useMediaQuery('(min-width: 768px)');
  const [activeImage, setActiveImage] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [showBar, setShowBar] = useState(false);
  const buyRef = useRef<HTMLDivElement>(null);

  const product = products.find((p) => p.id === id);
  const related = useMemo(
    () => (product ? products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 3) : []),
    [products, product],
  );

  usePageMeta(product?.name ?? 'Product', (product?.tagline || product?.description)?.slice(0, 155));
  useEffect(() => {
    setActiveImage(0);
  }, [id]);

  // Pick the first option that is in stock.
  useEffect(() => {
    const options = product?.variants || [];
    setVariantId(options.find((v) => v.stock !== 0)?.id ?? options[0]?.id ?? null);
  }, [product?.id]);

  // The buy bar slides in once the main "Add to bag" button scrolls out of view.
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setShowBar(!entry.isIntersecting && entry.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [product?.id, loading]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-500"><Loader2 className="animate-spin" /></div>;

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 text-center px-6">
        <p className="text-gray-400">This product isn't available any more.</p>
        <Link to="/shop" className="border border-white/15 px-8 py-3 text-sm hover:bg-white hover:text-black transition-colors">Back to the shop</Link>
      </div>
    );
  }

  const variants = product.variants || [];
  const variant = variants.find((v) => v.id === variantId);
  const price = variant?.price ?? product.price;
  const soldOut = product.status === 'out_of_stock' || variant?.stock === 0;
  const notForSale = soldOut || !!product.sample;
  const buyLabel = product.sample ? 'Sample piece, not for sale' : soldOut ? 'Sold out' : 'Add to bag';
  const saved = wishlist.has(product.id);
  const discount = discountPercent(price, product.mrp);
  const lowStock = typeof (variant?.stock ?? product.stock) === 'number' && (variant?.stock ?? product.stock)! > 0 && (variant?.stock ?? product.stock)! <= 5;
  const canTurn = (product.frames?.length ?? 0) >= 8 && !reduce && wide;
  const closeUps = product.details?.length ? product.details : product.images.slice(1, 4).map((image) => ({ image, title: '', text: '' }));
  const add = () => addToCart(product, variant);

  return (
    <div className="relative bg-luxury-black">
      {/* Scene 1: the piece floats in its case */}
      <section className="relative min-h-[100svh] pt-28 md:pt-32 pb-16 px-6 md:px-12 max-w-[1400px] mx-auto grid lg:grid-cols-[1fr_1.05fr] gap-10 lg:gap-16 items-center">
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'conic-gradient(from 180deg at 70% 0%, transparent 160deg, rgb(255 243 214 / 0.08) 175deg, rgb(255 243 214 / 0.12) 180deg, rgb(255 243 214 / 0.08) 185deg, transparent 200deg)' }} />

        <div className="relative order-2 lg:order-1">
          <Link to="/shop" className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-8"><ArrowLeft size={14} /> Shop</Link>
          <p className="text-sm text-luxury-gold mb-3">{product.category}</p>
          <h1 className="font-display font-bold text-5xl md:text-7xl leading-[0.95] tracking-[-0.04em] text-luxury-white">{product.name}</h1>
          {product.tagline && <p className="mt-5 text-lg text-luxury-white/65 max-w-lg leading-relaxed">{product.tagline}</p>}

          <div className="mt-8">
            <p className="font-display text-3xl text-luxury-white tabular-nums">
              {formatCurrency(price, product.currency)}
              {discount > 0 && (
                <span className="ml-3 font-sans text-base text-gray-500">
                  MRP <s>{formatCurrency(product.mrp!, product.currency)}</s> <span className="text-luxury-gold">{discount}% off</span>
                </span>
              )}
            </p>
            {product.currency === 'INR' && <p className="text-xs text-gray-500 mt-1">Inclusive of all taxes</p>}
          </div>

          {variants.length > 0 && (
            <fieldset className="mt-8">
              <legend className="text-sm text-gray-400 mb-3">Choose an option</legend>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const selected = v.id === variantId;
                  const out = v.stock === 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVariantId(v.id)}
                      aria-pressed={selected}
                      className={cn(
                        'px-4 py-2 text-sm border transition-colors',
                        selected ? 'bg-luxury-white text-luxury-black border-luxury-white' : 'border-white/20 text-luxury-white/80 hover:border-white/50',
                        out && 'line-through opacity-50',
                      )}
                    >
                      {v.name}{out ? ' (sold out)' : ''}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {product.sample && <p className="text-sm text-luxury-white/50 mt-6">This is a sample piece showing how the store works. Real products appear here once the store adds them.</p>}
          {lowStock && <p className="text-sm text-amber-300 mt-6">Only {variant?.stock ?? product.stock} left in stock.</p>}

          <div ref={buyRef} className="flex gap-3 mt-8 max-w-md">
            <button
              disabled={notForSale}
              onClick={add}
              className="flex-1 bg-luxury-white text-luxury-black py-4 text-sm font-semibold hover:bg-luxury-gold transition-colors disabled:opacity-40 disabled:hover:bg-luxury-white"
            >
              {buyLabel}
            </button>
            <button
              onClick={() => wishlist.toggle(product.id)}
              aria-label={saved ? 'Remove from saved items' : 'Save for later'}
              className="w-14 border border-white/20 flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <Heart size={18} className={saved ? 'fill-luxury-gold text-luxury-gold' : ''} />
            </button>
          </div>
          {canTurn && <p className="mt-10 flex items-center gap-3 text-sm text-luxury-white/50"><span className="w-10 h-px bg-luxury-gold" /> Scroll to turn it</p>}
        </div>

        <div className="relative order-1 lg:order-2 w-full max-w-lg mx-auto">
          <TiltCard max={8}>
            <motion.div
              animate={reduce ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="vitrine reflect aspect-[4/5] overflow-hidden"
            >
              {product.images[activeImage] && (
                <motion.img
                  key={activeImage}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5 }}
                  src={product.images[activeImage]}
                  alt={product.name}
                  className="absolute inset-[6%] w-[88%] h-[88%] object-cover"
                  style={{ boxShadow: '0 40px 50px -30px rgb(0 0 0 / 0.9)' }}
                />
              )}
            </motion.div>
          </TiltCard>
          <div aria-hidden className="mx-auto mt-10 w-3/4 h-8" style={{ background: 'radial-gradient(ellipse at center, rgb(0 0 0 / 0.75), transparent 70%)' }} />
          {product.images.length > 1 && (
            <div className="flex gap-3 justify-center mt-4">
              {product.images.slice(0, 6).map((img, i) => (
                <button key={img + i} onClick={() => setActiveImage(i)} aria-label={`Show photo ${i + 1}`} className={cn('w-16 h-16 overflow-hidden border transition-colors', i === activeImage ? 'border-luxury-gold' : 'border-white/10 opacity-60 hover:opacity-100')}>
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Scene 2: a full turn on scroll (only when the product has turn frames) */}
      {canTurn && <TurnScene frames={product.frames!} name={product.name} />}

      {/* Scene 3: close-ups */}
      {closeUps.length > 0 && (
        <section className="px-6 md:px-12 py-24 md:py-32 max-w-[1400px] mx-auto">
          <h2 className="font-display font-bold text-4xl md:text-6xl tracking-[-0.03em] mb-12">Up close</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {closeUps.map((d, i) => (
              <motion.figure
                key={d.image + i}
                initial={reduce ? false : { opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 0.7, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="aspect-[4/3] overflow-hidden border border-white/10 bg-graphite-2">
                  <img src={d.image} alt={d.title || `${product.name}, detail ${i + 1}`} loading="lazy" className="w-full h-full object-cover" />
                </div>
                {d.title && <figcaption className="mt-4"><span className="block font-display font-semibold text-xl">{d.title}</span>{d.text && <span className="block mt-1 text-luxury-white/60">{d.text}</span>}</figcaption>}
              </motion.figure>
            ))}
          </div>
        </section>
      )}

      {/* Scene 4: the story and the details */}
      <section className="px-6 md:px-12 py-24 md:py-32 max-w-[1400px] mx-auto grid lg:grid-cols-2 gap-16 border-t border-white/10">
        <div>
          <h2 className="font-display font-bold text-4xl md:text-5xl tracking-[-0.03em] mb-6">About this piece</h2>
          <p className="text-luxury-white/70 leading-relaxed whitespace-pre-line max-w-prose">{product.description}</p>
        </div>
        <div>
          {product.specs && product.specs.length > 0 && (
            <dl className="divide-y divide-white/10 border-y border-white/10">
              {product.specs.map((s) => (
                <div key={s.label} className="flex justify-between gap-6 py-4">
                  <dt className="text-luxury-white/55">{s.label}</dt>
                  <dd className="text-right">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <ul className="space-y-4 text-sm text-gray-400 mt-10">
            <li className="flex items-center gap-3"><Truck size={16} className="text-luxury-gold" /> Delivery included in the price, with tracking in your account.</li>
            <li className="flex items-center gap-3"><ShieldCheck size={16} className="text-luxury-gold" /> {product.currency === 'INR' ? 'Pay by UPI, card or net banking through Razorpay.' : 'Pay securely with PayPal or card.'}</li>
            <li className="flex items-center gap-3"><RotateCcw size={16} className="text-luxury-gold" /> Questions about an order? Message us from your account.</li>
          </ul>
        </div>
      </section>

      <div className="px-6 md:px-12 max-w-[1400px] mx-auto pb-16">
        {!product.sample && <Reviews productId={product.id} />}

        {related.length > 0 && (
          <section className="mt-32">
            <h2 className="text-3xl md:text-4xl font-display font-bold tracking-[-0.03em] mb-10">You may also like</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {related.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
            </div>
          </section>
        )}
      </div>

      {/* Sticky buy bar */}
      <AnimatePresence>
        {showBar && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            className="fixed bottom-4 inset-x-4 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 z-40 md:w-[560px] bg-graphite-2/95 backdrop-blur border border-white/10 shadow-2xl p-3 flex items-center gap-4"
          >
            {product.images[0] && <img src={product.images[0]} alt="" className="w-12 h-12 object-cover hidden sm:block" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white truncate">{product.name}{variant ? ` (${variant.name})` : ''}</p>
              <p className="text-sm text-luxury-white/60">{formatCurrency(price, product.currency)}</p>
            </div>
            <button disabled={notForSale} onClick={add} className="bg-luxury-white text-luxury-black px-5 py-3 text-sm font-semibold hover:bg-luxury-gold transition-colors disabled:opacity-40">
              {product.sample ? 'Sample' : soldOut ? 'Sold out' : 'Add to bag'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
