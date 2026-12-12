import { useEffect, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { motion } from 'motion/react';
import { Package, Loader2, ChevronRight } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { cn, formatCurrency } from '../lib/utils';
import { orderDate, statusLabel } from '../lib/orders';
import { usePageMeta } from '../hooks/usePageMeta';

export default function Orders() {
  const { user, loading } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);

  usePageMeta('Your orders');

  // Live list: status changes made by the store appear without a refresh.
  useEffect(() => {
    if (!user) { setFetching(false); return; }
    const q = query(collection(db, 'orders'), where('buyerId', '==', user.uid), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        // Orders still waiting for payment were never paid, so they are not shown.
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o: any) => o.status !== 'PENDING'));
        setFetching(false);
      },
      (err) => {
        console.error('Orders load failed', err);
        setError('We could not load your orders. Please refresh the page.');
        setFetching(false);
      },
    );
  }, [user]);

  if (loading || fetching) return <div className="min-h-screen flex items-center justify-center text-gray-500"><Loader2 className="animate-spin" /></div>;
  if (!user) return <Navigate to="/auth" />;

  return (
    <div className="pt-36 px-6 md:px-12 pb-32 max-w-4xl mx-auto min-h-screen">
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-6 mb-16">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-luxury-gold mb-4">Your account</p>
          <h1 className="text-5xl md:text-7xl font-display font-light tracking-tight">Orders</h1>
        </div>
        <div className="flex gap-3">
          <Link to="/profile" className="rounded-full border border-white/15 px-6 py-3 text-sm hover:bg-white/10 transition-colors">Profile</Link>
          <Link to="/shop" className="rounded-full bg-white text-black px-6 py-3 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">Shop</Link>
        </div>
      </div>

      {error ? (
        <p className="text-center text-gray-400">{error}</p>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-white/[0.02] p-16 text-center space-y-6">
          <Package size={40} strokeWidth={1} className="mx-auto text-gray-600" />
          <p className="text-gray-400">You haven't placed any orders yet.</p>
          <Link to="/shop" className="inline-block rounded-full bg-white text-black px-8 py-3 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">Start shopping</Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {orders.map((order, i) => {
            const date = orderDate(order);
            const items = order.items ?? [];
            return (
              <motion.li key={order.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }}>
                <Link to={`/track?order=${order.id}`} className="group flex items-center gap-6 rounded-2xl border border-white/10 bg-white/[0.02] p-6 hover:border-luxury-gold/40 transition-colors">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/5 shrink-0">
                    {items[0]?.image ? <img src={items[0].image} alt="" className="w-full h-full object-cover" /> : <Package className="m-5 text-gray-600" size={22} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white truncate">
                      {items[0]?.name ?? order.productName ?? 'Order'}
                      {items.length > 1 && <span className="text-gray-500"> and {items.length - 1} more</span>}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {date ? date.toLocaleDateString() : ''} · <span className="font-mono">{order.id}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-white">{formatCurrency(Number(order.total ?? order.amount ?? 0), order.currency || 'GBP')}</p>
                    <p className={cn('text-xs mt-1', ['CANCELLED', 'REFUNDED'].includes(order.status) ? 'text-red-300' : 'text-luxury-gold')}>{statusLabel(order.status)}</p>
                  </div>
                  <ChevronRight size={18} className="text-gray-600 group-hover:text-white transition-colors" />
                </Link>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
