import React from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Truck, Heart, MessageSquare } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { usePageMeta } from '../hooks/usePageMeta';
import ProductCard from '../components/ProductCard';

const ease = [0.22, 1, 0.36, 1] as const;

export default function Landing() {
  const { products } = useProducts();
  const featured = products.filter((p) => p.status === 'active').slice(0, 3);

  usePageMeta('', 'Luxe Doow: a considered collection of premium objects, delivered to your door with secure checkout and order tracking.');

  return (
    <div className="relative bg-[#020202]">
      {/* Hero */}
      <section className="relative min-h-[100svh] w-full flex items-center justify-center overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&q=80&w=2000"
          className="absolute inset-0 w-full h-full object-cover brightness-[0.28]"
          alt=""
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-[#020202]" />

        <div className="relative z-10 text-center px-6 max-w-5xl">
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }} className="text-luxury-gold text-xs uppercase tracking-[0.5em] mb-10">
            Considered objects, delivered
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.2, delay: 0.1, ease }} className="text-6xl sm:text-8xl md:text-[10vw] font-display font-semibold leading-[0.9] tracking-tighter mb-10">
            LUXE <span className="text-luxury-gold italic font-medium">DOOW</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.3, ease }} className="text-gray-300 text-lg md:text-xl font-light max-w-2xl mx-auto mb-14 leading-relaxed">
            A small, carefully chosen collection of premium pieces for your home and wardrobe.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.5, ease }} className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/shop" className="group rounded-full bg-white text-black px-10 py-4 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors inline-flex items-center justify-center gap-2">
              Shop the collection <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link to="/track" className="rounded-full border border-white/25 px-10 py-4 text-sm hover:bg-white/10 transition-colors">
              Track an order
            </Link>
          </motion.div>
        </div>
      </section>

      {/* What customers get: every line here is a working feature of the store. */}
      <section className="py-24 px-6 md:px-12 border-y border-white/5">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {[
            { icon: ShieldCheck, title: 'Secure checkout', text: 'Pay with PayPal or card. We never see your card details.' },
            { icon: Truck, title: 'Delivery included', text: 'No surprise charges at checkout.' },
            { icon: MessageSquare, title: 'Order tracking', text: "See each order's status and courier tracking number." },
            { icon: Heart, title: 'Save for later', text: 'Keep a list of favourites across your devices.' },
          ].map((item, i) => (
            <motion.div key={item.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.7, ease }} className="space-y-3">
              <item.icon size={22} strokeWidth={1.25} className="text-luxury-gold" />
              <h3 className="text-lg font-display">{item.title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">{item.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="py-32 px-6 md:px-12 max-w-[1400px] mx-auto">
          <div className="flex flex-col md:flex-row justify-between md:items-end mb-16 gap-6">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">New in</p>
              <h2 className="text-5xl md:text-7xl font-display font-light tracking-tight">Latest pieces</h2>
            </div>
            <Link to="/shop" className="text-sm text-gray-400 hover:text-white inline-flex items-center gap-2 group">
              View all <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16">
            {featured.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        </section>
      )}

      <section className="py-32 px-6 bg-white text-black text-center">
        <h2 className="text-5xl md:text-7xl font-display font-light tracking-tight mb-8">Made to be kept.</h2>
        <p className="text-gray-600 text-lg max-w-xl mx-auto mb-12">Create an account to save your address, follow your orders and keep a list of favourites.</p>
        <Link to="/auth" className="inline-flex rounded-full bg-black text-white px-10 py-4 text-sm font-medium hover:bg-luxury-gold transition-colors">
          Create an account
        </Link>
      </section>
    </div>
  );
}
