import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Search, Loader2, Check, Package } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { cn, formatCurrency } from '../lib/utils';
import { ORDER_STEPS, orderDate, statusLabel, stepIndex } from '../lib/orders';
import { usePageMeta } from '../hooks/usePageMeta';

export default function Track() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [orderId, setOrderId] = useState(params.get('order') ?? '');
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePageMeta('Track your order');

  const lookup = async (id: string) => {
    const clean = id.trim();
    if (!clean || !user) return;
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const snap = await getDoc(doc(db, 'orders', clean));
      if (!snap.exists()) throw new Error('missing');
      setOrder({ id: snap.id, ...snap.data() });
      setParams({ order: clean }, { replace: true });
    } catch {
      // Firestore refuses orders that belong to someone else, which also lands here.
      setError("We couldn't find that order on your account. Check the order number in your confirmation.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && params.get('order')) lookup(params.get('order')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const current = order ? stepIndex(order.status) : -1;
  const created = order ? orderDate(order) : null;

  return (
    <div className="min-h-screen pt-36 px-6 pb-32">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-16">
          <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">Order tracking</p>
          <h1 className="text-5xl md:text-7xl font-display font-light tracking-tight mb-6">Where's my order?</h1>
          <p className="text-gray-400">Enter the order number from your confirmation.</p>
        </div>

        {!user ? (
          <div className="text-center rounded-2xl border border-white/10 bg-white/[0.02] p-10">
            <p className="text-gray-300 mb-6">Please sign in to see your orders.</p>
            <Link to="/auth" className="inline-block rounded-full bg-white text-black px-8 py-3 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">Sign in</Link>
          </div>
        ) : (
          <>
            <form onSubmit={(e) => { e.preventDefault(); lookup(orderId); }} className="relative mb-6">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
              <input
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="Order number"
                className="w-full rounded-full bg-white/[0.03] border border-white/10 py-4 pl-14 pr-36 font-mono text-sm outline-none focus:border-luxury-gold"
              />
              <button disabled={loading || !orderId.trim()} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white text-black px-6 py-2.5 text-sm font-medium disabled:opacity-40">
                {loading ? <Loader2 size={16} className="animate-spin" /> : 'Track'}
              </button>
            </form>
            <p className="text-center text-sm text-gray-500 mb-16">Or see everything in <Link to="/orders" className="underline underline-offset-4 hover:text-white">your orders</Link>.</p>

            {error && <p className="text-center text-sm text-red-300">{error}</p>}

            {order && (
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-white/10 bg-white/[0.02] p-8 md:p-10 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-gray-500 font-mono mb-2">{order.id}</p>
                    <h2 className="text-3xl font-display">{statusLabel(order.status)}</h2>
                    {created && <p className="text-sm text-gray-500 mt-1">Ordered {created.toLocaleDateString()}</p>}
                  </div>
                  <p className="text-xl">{formatCurrency(order.total, order.currency)}</p>
                </div>

                {current >= 0 && (
                  <ol className="grid grid-cols-4 gap-2">
                    {ORDER_STEPS.map((step, i) => (
                      <li key={step.status} className="space-y-3">
                        <div className={cn('h-1 rounded-full', i <= current ? 'bg-luxury-gold' : 'bg-white/10')} />
                        <div className="flex items-center gap-2 text-xs">
                          {i <= current && <Check size={12} className="text-luxury-gold" />}
                          <span className={i <= current ? 'text-white' : 'text-gray-500'}>{step.label}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {order.trackingNumber ? (
                  <div className="rounded-2xl bg-white/[0.03] p-5">
                    <p className="text-xs text-gray-500 mb-1">Courier tracking number</p>
                    <p className="font-mono text-lg">{order.trackingNumber}</p>
                  </div>
                ) : (
                  current >= 0 && current < 2 && <p className="text-sm text-gray-400">You'll see a courier tracking number here once your order ships.</p>
                )}

                <ul className="divide-y divide-white/5">
                  {(order.items ?? []).map((item: any) => (
                    <li key={item.productId} className="flex items-center gap-4 py-4">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/5 shrink-0">
                        {item.image ? <img src={item.image} alt="" className="w-full h-full object-cover" /> : <Package className="m-4 text-gray-600" size={20} />}
                      </div>
                      <span className="flex-1 text-sm">{item.name} × {item.quantity}</span>
                      <span className="text-sm">{formatCurrency(item.price * item.quantity, order.currency)}</span>
                    </li>
                  ))}
                </ul>

                {order.shippingAddress && (
                  <p className="text-sm text-gray-500">
                    Delivering to {order.shippingAddress.name}, {order.shippingAddress.street}, {order.shippingAddress.city} {order.shippingAddress.postcode}, {order.shippingAddress.country}
                  </p>
                )}
              </motion.div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
