import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ShieldCheck, PackageSearch, Heart } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { usePageMeta } from '../hooks/usePageMeta';
import { VitrineRing, CaseFace } from '../components/motion/VitrineRing';
import { TiltCard } from '../components/motion/TiltCard';
import { formatCurrency } from '../lib/utils';

const PROMISES = [
  { icon: ShieldCheck, title: 'Pay your way', body: 'UPI, cards and net banking through Razorpay, or PayPal for orders in pounds and dollars. We never see your card details, and prices are checked on our server before you pay.' },
  { icon: PackageSearch, title: 'Follow every order', body: "Each order's status and courier tracking number appear in your account as soon as it ships." },
  { icon: Heart, title: 'Keep a list', body: 'Save pieces for later and find them again on any device you sign in on.' },
];

function Intro() {
  return (
    <div className="max-w-xl">
      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="font-display font-bold text-luxury-white text-[13vw] md:text-[5rem] xl:text-[5.6rem] leading-[0.92] tracking-[-0.04em]"
      >
        Objects worth keeping
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.8 }}
        className="mt-5 text-base text-luxury-white/65 leading-relaxed max-w-md"
      >
        A small collection of premium pieces, chosen one at a time. Scroll to turn the cases.
      </motion.p>
    </div>
  );
}

export default function Landing() {
  const { products, loading } = useProducts();
  usePageMeta('', 'Luxe Doow: a considered collection of premium objects, delivered to your door with secure checkout and order tracking.');

  const live = products.filter((p) => p.status !== 'draft' && p.images.length > 0);
  const ring = live.filter((p) => p.status === 'active').slice(0, 6);
  const categories = Array.from(new Set<string>(live.map((p) => p.category))).map((name) => {
    const items = live.filter((p) => p.category === name);
    return { name, count: items.length, from: Math.min(...items.map((p) => p.price)), currency: items[0].currency, image: items[0].images[0] };
  });

  return (
    <div className="relative bg-luxury-black">
      {ring.length >= 3 ? (
        <VitrineRing products={ring} intro={<Intro />} />
      ) : (
        <section className="relative min-h-[100svh] px-6 md:px-12 pt-32 pb-16 max-w-[1400px] mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 40% 60% at 70% 0%, rgb(255 243 214 / 0.10), transparent 70%)' }} />
          <div className="relative">
            <Intro />
            <Link to="/shop" className="inline-block mt-10 px-8 py-4 bg-luxury-white text-luxury-black font-semibold hover:bg-luxury-gold transition-colors">
              Open the shop
            </Link>
          </div>
          <div className="relative max-w-sm w-full mx-auto">
            {ring[0] ? (
              <TiltCard>
                <Link to={`/product/${ring[0].id}`} aria-label={ring[0].name}><CaseFace product={ring[0]} /></Link>
              </TiltCard>
            ) : (
              <div className="vitrine aspect-[4/5] flex items-center justify-center text-sm text-luxury-white/50 text-center px-8">
                {loading ? 'Lighting the cases…' : 'New pieces are being placed in the cases. Check back soon.'}
              </div>
            )}
          </div>
        </section>
      )}

      {categories.length > 0 && (
        <section className="px-6 md:px-12 py-28 md:py-40 max-w-[1400px] mx-auto">
          <div className="flex items-end justify-between gap-6 mb-14">
            <h2 className="font-display font-semibold text-4xl md:text-6xl text-luxury-white tracking-[-0.03em]">Browse by kind</h2>
            <Link to="/shop" className="text-sm text-luxury-gold hover:text-luxury-white transition-colors underline underline-offset-4">
              All {live.length} pieces
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {categories.slice(0, 8).map((c) => (
              <TiltCard key={c.name}>
                <Link to={`/shop?category=${encodeURIComponent(c.name)}`} className="block vitrine aspect-[3/4] overflow-hidden group">
                  <img src={c.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-opacity duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-luxury-black via-luxury-black/20 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-5 md:p-6">
                    <h3 className="font-display font-semibold text-xl md:text-2xl text-luxury-white">{c.name}</h3>
                    <p className="text-sm text-luxury-white/60 mt-1">
                      {c.count} {c.count === 1 ? 'piece' : 'pieces'}, from {formatCurrency(c.from, c.currency)}
                    </p>
                  </div>
                </Link>
              </TiltCard>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-luxury-white/10">
        <div className="px-6 md:px-12 py-28 md:py-36 max-w-[1400px] mx-auto grid lg:grid-cols-[1fr_1.2fr] gap-16">
          <h2 className="font-display font-semibold text-4xl md:text-6xl text-luxury-white tracking-[-0.03em] max-w-md">Buying here is simple</h2>
          <ul className="divide-y divide-luxury-white/10">
            {PROMISES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="py-8 first:pt-0 flex gap-6">
                <Icon size={22} strokeWidth={1.5} className="text-luxury-gold shrink-0 mt-1" />
                <div>
                  <h3 className="font-display font-semibold text-xl text-luxury-white">{title}</h3>
                  <p className="mt-2 text-luxury-white/60 leading-relaxed max-w-prose">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative overflow-hidden border-t border-luxury-white/10">
        <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 40% 70% at 50% 0%, rgb(255 243 214 / 0.10), transparent 70%)' }} />
        <div className="relative px-6 md:px-12 py-32 md:py-44 max-w-[1400px] mx-auto text-center">
          <h2 className="font-display font-bold text-5xl md:text-8xl text-luxury-white tracking-[-0.04em]">See the whole collection</h2>
          <p className="mt-6 text-luxury-white/60 max-w-md mx-auto">Filter by kind, save favourites and check out in a few taps.</p>
          <Link to="/shop" className="inline-block mt-10 px-10 py-4 bg-luxury-gold text-luxury-black font-semibold hover:bg-luxury-white transition-colors">
            Open the shop
          </Link>
        </div>
      </section>
    </div>
  );
}
