import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion, useScroll, useTransform, useSpring, useMotionValueEvent, useReducedMotion, AnimatePresence,
  type MotionValue,
} from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Product } from '../../types';
import { formatCurrency } from '../../lib/utils';

/**
 * The signature moment of the site: a ring of lit glass cases in a dark gallery.
 * Scrolling turns the ring so each object rotates into the spotlight.
 * Needs at least 3 products; with fewer, the home page shows a single case instead.
 */
export function VitrineRing({ products, intro }: { products: Product[]; intro: React.ReactNode }) {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const n = products.length;
  const step = 360 / n;
  const [front, setFront] = useState(0);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const set = () => setCompact(mq.matches);
    set();
    mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
  }, []);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const rawRotation = useTransform(scrollYProgress, [0, 1], [0, -(n - 1) * step]);
  const rotation = useSpring(rawRotation, { stiffness: 90, damping: 22, mass: 0.6 });
  const tilt = useTransform(scrollYProgress, [0, 0.5, 1], [-8, -4, -8]);

  useMotionValueEvent(rawRotation, 'change', v => {
    const i = Math.min(n - 1, Math.max(0, Math.round(-v / step)));
    setFront(i);
  });

  /** Scroll the page so the given case faces the visitor. */
  const goTo = (i: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (travel * i) / (n - 1), behavior: 'smooth' });
  };

  if (reduce) {
    return (
      <section className="pt-40 pb-24 px-6 md:px-12 max-w-[1300px] mx-auto">
        {intro}
        <div className="mt-16 grid grid-cols-2 md:grid-cols-3 gap-6">
          {products.map(p => <CaseFace key={p.id} product={p} />)}
        </div>
      </section>
    );
  }

  const cardW = compact ? 170 : 250;
  const radius = Math.round((cardW / 2) / Math.tan(Math.PI / n) * (compact ? 1.35 : 1.55));
  const active = products[front];

  const captionBlock = (
          <div className="flex flex-col gap-5">
            <div aria-live="polite" className="min-h-[64px] md:min-h-[92px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35 }}
                >
                  <p className="text-sm text-luxury-gold">{active.category}</p>
                  <h2 className="text-2xl md:text-5xl font-display font-semibold text-luxury-white mt-1">{active.name}</h2>
                  <p className="hidden md:block mt-2 text-sm text-luxury-white/60 max-w-md line-clamp-1">{active.description}</p>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-display text-2xl text-luxury-white tabular-nums">{formatCurrency(active.price, active.currency)}</span>
              <Link
                to={`/product/${active.id}`}
                className="px-6 py-3 bg-luxury-white text-luxury-black text-sm font-semibold hover:bg-luxury-gold transition-colors"
              >
                View piece
              </Link>
              <div className="flex gap-1">
                <button onClick={() => goTo(Math.max(0, front - 1))} disabled={front === 0} aria-label="Previous piece"
                        className="w-11 h-11 border border-luxury-white/15 flex items-center justify-center text-luxury-white hover:border-luxury-gold disabled:opacity-30">
                  <ChevronLeft size={18} />
                </button>
                <button onClick={() => goTo(Math.min(n - 1, front + 1))} disabled={front === n - 1} aria-label="Next piece"
                        className="w-11 h-11 border border-luxury-white/15 flex items-center justify-center text-luxury-white hover:border-luxury-gold disabled:opacity-30">
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>
  );

  return (
    <section ref={sectionRef} style={{ height: `${100 + n * (compact ? 55 : 70)}vh` }} className="relative">
      <div className="sticky top-0 h-screen overflow-hidden">
        {/* Gallery lighting: one warm spotlight from above, darkness at the edges */}
        <div aria-hidden className="absolute inset-0 pointer-events-none">
          <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[900px] max-w-[160vw] h-[85vh]"
               style={{ background: 'conic-gradient(from 180deg at 50% 0%, transparent 160deg, rgb(255 243 214 / 0.10) 172deg, rgb(255 243 214 / 0.16) 180deg, rgb(255 243 214 / 0.10) 188deg, transparent 200deg)' }} />
          <div className="absolute inset-x-0 bottom-0 h-[38vh]"
               style={{ background: 'radial-gradient(ellipse 50% 60% at 50% 15%, rgb(255 243 214 / 0.07), transparent 70%), linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.5))' }} />
          <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 40%, rgb(0 0 0 / 0.6) 100%)' }} />
        </div>

        <div className="relative z-10 h-full max-w-[1400px] mx-auto px-6 md:px-12 pt-24 md:pt-28 grid grid-rows-[auto_1fr_auto] lg:grid-rows-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
          {/* Left column on desktop: intro on top, caption at the bottom */}
          <div className="lg:flex lg:flex-col lg:justify-between lg:pb-14 lg:pt-6">
            {intro}
            <div className="hidden lg:block">{captionBlock}</div>
          </div>

          {/* The ring */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center" style={{ perspective: compact ? 900 : 1500 }}>
            <motion.div
              className="relative"
              style={{ width: cardW, height: cardW * 1.25, transformStyle: 'preserve-3d', rotateX: tilt, rotateY: rotation }}
            >
              {products.map((p, i) => (
                <RingCase
                  key={p.id}
                  product={p}
                  angle={i * step}
                  radius={radius}
                  rotation={rotation}
                  width={cardW}
                  isFront={i === front}
                  onSelect={() => goTo(i)}
                />
              ))}
            </motion.div>
          </div>

          <div className="lg:hidden pb-6">{captionBlock}</div>
        </div>
      </div>
    </section>
  );
}

const RingCase: React.FC<{
  product: Product; angle: number; radius: number; rotation: MotionValue<number>;
  width: number; isFront: boolean; onSelect: () => void;
}> = ({ product, angle, radius, rotation, width, isFront, onSelect }) => {
  // How directly this case faces the visitor: 1 = in the spotlight, -1 = behind the ring.
  const facing = useTransform(rotation, r => Math.cos(((angle + r) * Math.PI) / 180));
  const brightness = useTransform(facing, [-1, 0, 1], [0.18, 0.4, 1]);
  const filter = useTransform(brightness, b => `brightness(${b})`);

  return (
    <motion.button
      type="button"
      onClick={onSelect}
      tabIndex={-1}
      aria-hidden={!isFront}
      className="absolute inset-0 text-left"
      style={{ transform: `rotateY(${angle}deg) translateZ(${radius}px)`, filter, backfaceVisibility: 'hidden', width }}
    >
      <CaseFace product={product} lit={isFront} />
    </motion.button>
  );
}

export const CaseFace: React.FC<{ product: Product; lit?: boolean; reflect?: boolean }> = ({ product, lit = true, reflect = true }) => {
  return (
    <div className={`vitrine ${reflect ? 'reflect' : ''} aspect-[4/5] w-full overflow-hidden transition-[border-color] duration-500 ${lit ? 'border-luxury-gold/50' : ''}`}>
      <img
        src={product.images[0]}
        alt={product.name}
        loading="lazy"
        draggable={false}
        className="absolute inset-[10%] w-[80%] h-[80%] object-cover"
        style={{ boxShadow: '0 30px 40px -20px rgb(0 0 0 / 0.9)' }}
      />
      {/* plinth */}
      <div className="absolute inset-x-0 bottom-0 h-[8%] bg-gradient-to-b from-white/10 to-transparent border-t border-white/10" />
    </div>
  );
}
