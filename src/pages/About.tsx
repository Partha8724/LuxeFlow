import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import { BUSINESS as B } from '../config/business';

const ease = [0.16, 1, 0.3, 1] as const;

const PRINCIPLES = [
  { title: 'Fewer pieces', text: 'We keep the collection small so each piece is chosen on purpose, photographed properly and described honestly.' },
  { title: 'Clear prices', text: 'The price you see includes all taxes and delivery. Every price is checked on our server when you pay, so it cannot change at checkout.' },
  { title: 'Looked after', text: 'Every order can be followed from your account, and a real person answers messages within one working day.' },
];

const STEPS = [
  { title: 'Choose', text: 'Browse the collection, pick an option and add it to your bag. Save anything you want to come back to.' },
  { title: 'Pay', text: 'UPI, card or net banking through Razorpay, PayPal for orders in other currencies, or cash on delivery where it is offered.' },
  { title: 'Receive', text: `Orders ship within ${B.dispatchDays}. A tracking number appears in your account and arrives by email.` },
  { title: 'Change your mind', text: `Ask to return a piece within ${B.returnWindowDays} days of delivery. Refunds go back the way you paid.` },
];

export default function About() {
  usePageMeta('About us', 'Luxe Doow: a small collection of premium pieces with clear prices, tracked delivery and real people to help.');
  const reduce = useReducedMotion();
  const rise = (i = 0) => (reduce ? {} : { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { delay: i * 0.08, duration: 0.8, ease } });

  return (
    <div className="min-h-screen">
      <section className="relative pt-40 md:pt-52 pb-28 px-6 md:px-12 overflow-hidden">
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 50% 60% at 30% 0%, rgb(255 243 214 / 0.09), transparent 70%)' }} />
        <div className="relative max-w-[1400px] mx-auto">
          <motion.h1 {...rise()} className="font-display font-bold text-6xl md:text-[8rem] leading-[0.9] tracking-[-0.05em] max-w-5xl">
            Fewer things, chosen well.
          </motion.h1>
          <motion.p {...rise(1)} className="mt-10 text-xl text-luxury-white/65 leading-relaxed max-w-2xl">
            {B.brand} is a small collection of premium pieces for the home and wardrobe, shown the way they deserve and delivered to your door.
          </motion.p>
        </div>
      </section>

      <section className="border-t border-white/[0.07] px-6 md:px-12 py-24 md:py-32">
        <div className="max-w-[1400px] mx-auto grid md:grid-cols-3 gap-12 md:gap-16">
          {PRINCIPLES.map((p, i) => (
            <motion.div key={p.title} {...rise(i)}>
              <h2 className="font-display font-bold text-3xl tracking-[-0.03em]">{p.title}</h2>
              <p className="mt-4 text-luxury-white/60 leading-relaxed">{p.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="border-t border-white/[0.07] px-6 md:px-12 py-24 md:py-32">
        <div className="max-w-[1400px] mx-auto grid lg:grid-cols-[1fr_1.4fr] gap-16">
          <motion.h2 {...rise()} className="font-display font-bold text-4xl md:text-6xl tracking-[-0.03em] max-w-sm">How buying works</motion.h2>
          <ol className="divide-y divide-white/10">
            {STEPS.map((s, i) => (
              <motion.li key={s.title} {...rise(i)} className="py-8 first:pt-0 grid grid-cols-[3rem_1fr] gap-4">
                <span className="font-display text-luxury-gold text-xl tabular-nums">{i + 1}</span>
                <div>
                  <h3 className="font-display font-semibold text-2xl">{s.title}</h3>
                  <p className="mt-2 text-luxury-white/60 leading-relaxed max-w-prose">{s.text}</p>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-white/[0.07] px-6 md:px-12 py-28 text-center">
        <h2 className="font-display font-bold text-5xl md:text-7xl tracking-[-0.04em]">See the collection</h2>
        <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/shop" className="bg-luxury-white text-luxury-black px-10 py-4 text-sm font-semibold hover:bg-luxury-gold transition-colors">Open the shop</Link>
          <Link to="/contact" className="border border-white/20 px-10 py-4 text-sm hover:bg-white/5 transition-colors">Contact us</Link>
        </div>
      </section>
    </div>
  );
}
