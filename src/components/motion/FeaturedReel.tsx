import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform, useSpring, useReducedMotion } from 'motion/react';
import type { Product } from '../../types';
import { formatCurrency } from '../../lib/utils';

/**
 * A row of large glass cases that glides sideways as you scroll down, like the
 * galleries on Apple's product pages. The section pins while the row moves, then
 * the page carries on. Phones and reduced-motion visitors get a row they swipe instead.
 */
export const FeaturedReel: React.FC<{ products: Product[]; title: string }> = ({ products, title }) => {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setWide(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // How far the row has to travel so its last case ends at the right edge.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setDistance(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [products.length, wide]);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const raw = useTransform(scrollYProgress, [0, 1], [0, -distance]);
  const x = useSpring(raw, { stiffness: 120, damping: 28, mass: 0.5 });
  const bar = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });

  const cards = products.map((p, i) => (
    <Link
      key={p.id}
      to={`/product/${p.id}`}
      className="group shrink-0 w-[72vw] sm:w-[48vw] md:w-[30vw] lg:w-[26vw] max-w-[440px] snap-start"
    >
      <div className="vitrine aspect-[4/5] overflow-hidden">
        {p.images[0] && (
          <img
            src={p.images[0]}
            alt={p.name}
            loading={i < 3 ? 'eager' : 'lazy'}
            className="absolute inset-[7%] w-[86%] h-[86%] object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            style={{ boxShadow: '0 30px 40px -24px rgb(0 0 0 / 0.9)' }}
          />
        )}
        <span className="absolute top-4 left-4 z-10 text-xs bg-luxury-black/70 backdrop-blur px-2.5 py-1 text-luxury-white/80">{p.category}</span>
      </div>
      <div className="mt-5 flex items-baseline justify-between gap-4">
        <h3 className="font-display font-semibold text-xl md:text-2xl text-luxury-white group-hover:text-luxury-gold transition-colors">{p.name}</h3>
        <span className="text-luxury-white/80 tabular-nums whitespace-nowrap">{formatCurrency(p.price, p.currency)}</span>
      </div>
      {p.tagline && <p className="mt-1 text-sm text-luxury-white/50 line-clamp-1">{p.tagline}</p>}
    </Link>
  ));

  const heading = (
    <div className="flex items-end justify-between gap-6 px-6 md:px-12 mb-10">
      <h2 className="font-display font-bold text-4xl md:text-6xl tracking-[-0.03em] text-luxury-white">{title}</h2>
      <p className="text-sm text-luxury-white/50 hidden sm:block">{wide && !reduce ? 'Keep scrolling to browse' : 'Swipe to browse'}</p>
    </div>
  );

  if (reduce || !wide) {
    return (
      <section className="py-16">
        {heading}
        <div className="flex gap-6 overflow-x-auto snap-x snap-mandatory px-6 pb-4 [scrollbar-width:none]">{cards}</div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} style={{ height: `calc(100vh + ${distance}px)` }} className="relative">
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col justify-center">
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 50% 50% at 50% 0%, rgb(255 243 214 / 0.07), transparent 70%)' }} />
        {heading}
        <motion.div ref={trackRef} style={{ x }} className="relative flex gap-8 px-6 md:px-12 will-change-transform">
          {cards}
        </motion.div>
        <div className="relative mx-6 md:mx-12 mt-12 h-[2px] bg-luxury-white/10" aria-hidden>
          <motion.div style={{ scaleX: bar }} className="absolute inset-0 origin-left bg-luxury-gold" />
        </div>
      </div>
    </section>
  );
};
