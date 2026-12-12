import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';

const ease = [0.22, 1, 0.36, 1] as const;

const sections = [
  {
    title: 'What we sell',
    text: 'A small collection of premium pieces for the home and wardrobe. Every product page shows the full price, what is in stock and what other customers think.',
  },
  {
    title: 'How ordering works',
    text: 'Add pieces to your bag, sign in, enter your delivery address and pay securely with PayPal or a card. You get an order number straight away.',
  },
  {
    title: 'Delivery and tracking',
    text: 'Delivery is included in the price. You can follow each order from your account, and a courier tracking number appears once it ships.',
  },
  {
    title: 'Talk to us',
    text: 'Questions about a product or an order? Sign in and use the message button at the bottom of any page. A real person replies.',
  },
];

export default function About() {
  usePageMeta('About us', 'How Luxe Doow works: what we sell, how to order, delivery and tracking.');

  return (
    <div className="min-h-screen pt-40 pb-32 px-6 md:px-12">
      <div className="max-w-4xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }} className="mb-24">
          <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-6">About Luxe Doow</p>
          <h1 className="text-5xl md:text-7xl font-display font-light tracking-tight leading-[1.05] mb-8">Fewer things, chosen well.</h1>
          <p className="text-lg text-gray-400 leading-relaxed max-w-2xl">
            We keep the collection small so each piece gets the attention it deserves, and we keep buying simple, secure and clear.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-14">
          {sections.map((s, i) => (
            <motion.div key={s.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.8, ease }}>
              <h2 className="text-2xl font-display mb-3">{s.title}</h2>
              <p className="text-gray-400 leading-relaxed">{s.text}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-24">
          <Link to="/shop" className="inline-flex rounded-full bg-white text-black px-10 py-4 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">Shop the collection</Link>
        </div>
      </div>
    </div>
  );
}
