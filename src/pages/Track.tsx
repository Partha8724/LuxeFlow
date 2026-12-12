import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Search, Loader2, Check, Package } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { api, apiError } from '../lib/api';
import { cn, formatCurrency } from '../lib/utils';
import { ORDER_STEPS, orderDate, statusLabel, stepIndex } from '../lib/orders';
import { usePageMeta } from '../hooks/usePageMeta';

export default function Track() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [orderId, setOrderId] = useState(params.get('order') ?? '');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePageMeta('Track your order', 'Follow a Luxe Doow order with its order number and the email you used at checkout.');

  useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const lookup = async (id: string, mail: string) => {
    const clean = id.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      // Signed-in customers read their own order directly; anyone else asks the server,
      // which checks the email matches the order.
      if (user) {
        try {
          const snap = await getDoc(doc(db, 'orders', clean));
          if (snap.exists()) {
            setOrder({ id: snap.id, ...snap.data() });
            setParams({ order: clean }, { replace: true });
            return;
          }
        } catch {
          /* not this account's order: try with the email below */
        }
      }
      if (!mail.trim()) throw new Error('Enter the email you used at checkout.');
      const res = await api.post('/track', { orderId: clean, email: mail.trim() });
      const o = res.data;
      setOrder({ ...o, createdAt: o.createdAt ? { seconds: o.createdAt / 1000 } : null });
      setParams({ order: clean }, { replace: true });
    } catch (e: any) {
      setError(e?.response ? apiError(e) : e?.message || 'Tracking is not available right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && params.get('order')) lookup(params.get('order')!, user.email || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const current = order ? stepIndex(order.status) : -1;
  const created = order ? orderDate(order) : null;
  const field = 'w-full bg-white/[0.03] border border-white/15 py-4 px-4 text-sm outline-none focus:border-luxury-gold transition-colors';

  return (
    <div className="min-h-screen pt-36 md:pt-44 px-6 pb-32">
      <div className="max-w-3xl mx-auto">
        <div className="mb-14">
          <h1 className="text-5xl md:text-7xl font-display font-bold tracking-[-0.04em] leading-[0.95] mb-6">Where's my order?</h1>
          <p className="text-luxury-white/60 text-lg">Enter the order number from your confirmation email{user ? '' : ' and the email you used at checkout'}.</p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); lookup(orderId, email); }} className="grid sm:grid-cols-[1.2fr_1fr_auto] gap-3 mb-6">
          <label className="block">
            <span className="sr-only">Order number</span>
            <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Order number" required className={cn(field, 'font-mono')} />
          </label>
          <label className="block">
            <span className="sr-only">Email used at checkout</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email used at checkout" required={!user} className={field} />
          </label>
          <button disabled={loading || !orderId.trim()} className="bg-luxury-white text-luxury-black px-8 py-4 text-sm font-semibold hover:bg-luxury-gold transition-colors disabled:opacity-40 flex items-center justify-center">
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Track'}
          </button>
        </form>
        <p className="text-sm text-gray-500 mb-16">
          {user ? <>Or see everything in <Link to="/orders" className="underline underline-offset-4 hover:text-white">your orders</Link>.</> : <>Have an account? <Link to="/auth" className="underline underline-offset-4 hover:text-white">Sign in</Link> to see all your orders.</>}
        </p>

        {error && <p role="alert" className="text-sm text-red-300 mb-10">{error}</p>}

            {order && (
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="border border-white/10 bg-white/[0.02] p-8 md:p-10 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-gray-500 font-mono mb-2">{order.id}</p>
                    <h2 className="text-3xl font-display font-bold tracking-[-0.03em]">{statusLabel(order.status)}</h2>
                    {created && <p className="text-sm text-gray-500 mt-1">Ordered {created.toLocaleDateString()}</p>}
                  </div>
                  <p className="text-xl">{formatCurrency(order.total, order.currency)}</p>
                </div>

                {current >= 0 && (
                  <ol className="grid grid-cols-4 gap-2">
                    {ORDER_STEPS.map((step, i) => (
                      <li key={step.status} className="space-y-3">
                        <div className={cn('h-1', i <= current ? 'bg-luxury-gold' : 'bg-white/10')} />
                        <div className="flex items-center gap-2 text-xs">
                          {i <= current && <Check size={12} className="text-luxury-gold" />}
                          <span className={i <= current ? 'text-white' : 'text-gray-500'}>{step.label}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {order.trackingNumber ? (
                  <div className="bg-white/[0.03] p-5 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Courier tracking number{order.carrier ? ` (${order.carrier})` : ''}</p>
                      <p className="font-mono text-lg">{order.trackingNumber}</p>
                    </div>
                    <a href={`https://t.17track.net/en#nums=${encodeURIComponent(order.trackingNumber)}`} target="_blank" rel="noopener noreferrer" className="border border-white/20 px-5 py-2.5 text-sm hover:bg-white/5 transition-colors">
                      Follow the parcel
                    </a>
                  </div>
                ) : (
                  current >= 0 && current < 2 && <p className="text-sm text-gray-400">You'll see a courier tracking number here once your order ships.</p>
                )}

                <ul className="divide-y divide-white/5">
                  {(order.items ?? []).map((item: any) => (
                    <li key={`${item.name}-${item.productId || ''}`} className="flex items-center gap-4 py-4">
                      <div className="w-14 h-14 overflow-hidden bg-white/5 shrink-0">
                        {item.image ? <img src={item.image} alt="" className="w-full h-full object-cover" /> : <Package className="m-4 text-gray-600" size={20} />}
                      </div>
                      <span className="flex-1 text-sm">{item.name} × {item.quantity}</span>
                      <span className="text-sm">{formatCurrency(item.price * item.quantity, order.currency)}</span>
                    </li>
                  ))}
                </ul>

                {!order.shippingAddress && order.city && <p className="text-sm text-gray-500">Delivering to {order.city}</p>}
                {order.shippingAddress && (
                  <p className="text-sm text-gray-500">
                    Delivering to {order.shippingAddress.name}, {order.shippingAddress.street}, {order.shippingAddress.city} {order.shippingAddress.postcode}, {order.shippingAddress.country}
                  </p>
                )}
              </motion.div>
            )}
      </div>
    </div>
  );
}
