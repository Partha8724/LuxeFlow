import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { cn } from '../../lib/utils';

export function money(amount: number, currency = 'GBP') {
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount || 0);
  } catch {
    return `${(amount || 0).toFixed(2)} ${currency}`;
  }
}

/**
 * Orders that were placed for real: paid online, or confirmed for cash on
 * delivery. PENDING means checkout was abandoned.
 */
export const PAID_STATUSES = ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED'];

/** Live list of the most recent orders. Only admins can read every order. */
export function useAllOrders(max = 500) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(max));
    return onSnapshot(
      q,
      (snap) => {
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Orders could not be loaded. Check that your account has the ADMIN role and the Firestore rules are deployed.');
        setLoading(false);
      },
    );
  }, [max]);

  return { orders, loading, error };
}

export function Card({ className, children }: { className?: string; children: any; key?: string }) {
  return <div className={cn('rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6', className)}>{children}</div>;
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: any; key?: string }) {
  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3 text-sm',
        tone === 'error' && 'border-red-500/30 bg-red-500/5 text-red-300',
        tone === 'success' && 'border-green-500/30 bg-green-500/5 text-green-300',
        tone === 'info' && 'border-white/10 bg-white/[0.03] text-gray-400',
      )}
    >
      {children}
    </div>
  );
}

export const inputClass =
  'w-full rounded-xl bg-black/40 border border-white/10 px-4 py-3 text-sm outline-none focus:border-luxury-gold transition-colors placeholder:text-gray-600';

export const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
