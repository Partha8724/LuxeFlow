import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useProducts } from '../../hooks/useProducts';
import { BUSINESS as B } from '../../config/business';
import { Wordmark } from './SiteHeader';

function Newsletter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      await addDoc(collection(db, 'subscribers'), { email: email.trim().toLowerCase().slice(0, 200), source: 'footer', createdAt: serverTimestamp() });
      setState('done');
    } catch (err) {
      console.error(err);
      setState('error');
    }
  };

  return (
    <div className="max-w-md">
      <h2 className="font-display font-bold text-3xl md:text-4xl tracking-[-0.03em]">Hear about new pieces first</h2>
      <p className="mt-3 text-luxury-white/55">One email when something new arrives. No spam; leave whenever you like.</p>
      {state === 'done' ? (
        <p role="status" className="mt-6 text-luxury-gold">You're on the list. Thank you.</p>
      ) : (
        <form onSubmit={join} className="mt-6 flex border-b border-white/25 focus-within:border-luxury-gold transition-colors">
          <label className="sr-only" htmlFor="newsletter-email">Email address</label>
          <input
            id="newsletter-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email address"
            className="flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-luxury-white/35"
          />
          <button disabled={state === 'sending'} aria-label="Join the list" className="px-2 text-luxury-white/80 hover:text-luxury-gold disabled:opacity-40">
            <ArrowRight size={18} />
          </button>
        </form>
      )}
      {state === 'error' && <p role="alert" className="mt-3 text-sm text-red-300">That did not work. Please try again in a moment.</p>}
    </div>
  );
}

export function SiteFooter() {
  const { products } = useProducts();
  const categories = Array.from(new Set<string>(products.map((p) => p.category))).slice(0, 4);
  const col = 'space-y-3 text-sm text-luxury-white/55';
  const head = 'text-sm font-semibold text-luxury-white mb-5';
  const a = 'hover:text-white transition-colors';

  return (
    <footer className="relative border-t border-white/[0.07] overflow-hidden">
      <div className="max-w-[1400px] mx-auto px-6 md:px-12 pt-24 pb-10">
        <div className="grid lg:grid-cols-[1.2fr_2fr] gap-16">
          <Newsletter />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
            <div>
              <h3 className={head}>Shop</h3>
              <ul className={col}>
                <li><Link to="/shop" className={a}>Everything</Link></li>
                {categories.map((c) => <li key={c}><Link to={`/shop?category=${encodeURIComponent(c)}`} className={a}>{c}</Link></li>)}
              </ul>
            </div>
            <div>
              <h3 className={head}>Help</h3>
              <ul className={col}>
                <li><Link to="/track" className={a}>Track an order</Link></li>
                <li><Link to="/shipping" className={a}>Shipping and delivery</Link></li>
                <li><Link to="/returns" className={a}>Returns and refunds</Link></li>
                <li><Link to="/contact" className={a}>Contact us</Link></li>
              </ul>
            </div>
            <div>
              <h3 className={head}>Your account</h3>
              <ul className={col}>
                <li><Link to="/orders" className={a}>Orders</Link></li>
                <li><Link to="/saved" className={a}>Saved items</Link></li>
                <li><Link to="/profile" className={a}>Profile and address</Link></li>
              </ul>
            </div>
            <div>
              <h3 className={head}>Company</h3>
              <ul className={col}>
                <li><Link to="/about" className={a}>About us</Link></li>
                <li><Link to="/privacy" className={a}>Privacy</Link></li>
                <li><Link to="/terms" className={a}>Terms of sale</Link></li>
                <li><Link to="/contact" className={a}>Grievance officer</Link></li>
              </ul>
            </div>
          </div>
        </div>

        {/* The name, set large, as a signature */}
        <div aria-hidden className="mt-24 select-none leading-none">
          <Wordmark accent={false} className="block text-[22vw] lg:text-[17rem] text-luxury-white/[0.06]" />
        </div>

        <div className="mt-8 pt-8 border-t border-white/[0.07] flex flex-col md:flex-row gap-4 md:items-center justify-between text-xs text-luxury-white/40">
          <p>© {new Date().getFullYear()} {B.legalName.replace(/\s*\(.*\)$/, '')}. All rights reserved.{B.gstin && ` GSTIN ${B.gstin}.`}</p>
          <p>Payments by Razorpay (UPI, cards, net banking) and PayPal. Prices include all taxes.</p>
        </div>
      </div>
    </footer>
  );
}
