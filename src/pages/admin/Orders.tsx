import { useState } from 'react';
import { RefreshCcw, Truck, ChevronDown } from 'lucide-react';
import { api, apiError } from '../../lib/api';
import { statusLabel, orderDate } from '../../lib/orders';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass, money, useAllOrders } from './shared';

const NEXT_STATUSES = [
  { value: 'PROCESSING', label: 'Being prepared' },
  { value: 'SHIPPED', label: 'On its way' },
  { value: 'COMPLETED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const METHOD_NAME: Record<string, string> = { upi: 'UPI', card: 'card', netbanking: 'net banking', wallet: 'wallet', emi: 'EMI', paylater: 'pay later', paypal: 'PayPal' };

function paymentText(order: any) {
  if (order.paymentProvider === 'cod') {
    return order.paymentStatus === 'collected'
      ? `Cash on delivery, ${money(Number(order.total), order.currency)} collected`
      : `Cash on delivery: courier collects ${money(Number(order.total), order.currency)}`;
  }
  if (order.status === 'PENDING') return 'Not paid (checkout not finished)';
  const method = METHOD_NAME[order.paymentMethod] || order.paymentMethod;
  if (order.paymentProvider === 'razorpay') return `Paid online${method ? ` by ${method}` : ''} through Razorpay`;
  return 'Paid by PayPal';
}

function OrderRow({ order }: { order: any; key?: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(order.status === 'PAID' || order.status === 'CONFIRMED' ? 'PROCESSING' : order.status);
  const [tracking, setTracking] = useState(order.trackingNumber || '');
  const [carrier, setCarrier] = useState(order.carrier || '');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const save = async () => {
    if (status === 'CANCELLED' && !window.confirm(order.paymentProvider === 'cod' ? 'Cancel this cash on delivery order?' : 'Cancel this order? Refund the customer in Razorpay or PayPal separately; this only changes the order status.')) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.post(`/orders/${encodeURIComponent(order.id)}/status`, { status, trackingNumber: tracking, carrier, notify });
      setMessage({ tone: 'success', text: notify ? 'Saved. The customer gets an email about it.' : 'Saved.' });
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e, 'The order could not be updated.') });
    } finally {
      setBusy(false);
    }
  };

  const syncCJ = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.post('/orders/sync-tracking', { orderId: order.id, supplierOrderId: order.supplierOrderId });
      setMessage(res.data.success ? { tone: 'success', text: `Tracking number ${res.data.tracking} added.` } : { tone: 'error', text: 'CJ has no tracking number for this order yet.' });
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e, 'CJ could not be reached.') });
    } finally {
      setBusy(false);
    }
  };

  const date = orderDate(order);
  const a = order.shippingAddress || {};
  const canUpdate = order.status !== 'PENDING';

  return (
    <li className="p-4">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-4 text-left">
        <div className="flex-1 min-w-0">
          <div className="text-sm text-white truncate">{a.name || order.buyerEmail || 'Customer'}</div>
          <div className="text-xs text-gray-500 mt-0.5 font-mono truncate">{order.id}{date && ` · ${date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`}</div>
        </div>
        <span className={cn('hidden sm:inline-block rounded-full border px-3 py-1 text-xs',
          ['PAID', 'CONFIRMED', 'PROCESSING'].includes(order.status) ? 'border-luxury-gold/40 text-luxury-gold' :
          order.status === 'SHIPPED' || order.status === 'COMPLETED' ? 'border-green-500/30 text-green-400' :
          'border-white/15 text-gray-500')}>{statusLabel(order.status)}</span>
        <span className="text-sm text-white w-24 text-right">{money(Number(order.total), order.currency)}</span>
        <ChevronDown size={16} className={cn('text-gray-500 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="mt-4 grid md:grid-cols-2 gap-6 rounded-xl bg-white/[0.02] border border-white/5 p-5">
          <div className="space-y-3 text-sm">
            <div className="text-xs text-gray-500">Items</div>
            <ul className="space-y-1.5">
              {(order.items || []).map((i: any) => (
                <li key={i.productId} className="flex justify-between gap-4">
                  <span className="text-gray-300">{i.quantity} × {i.name}</span>
                  <span className="text-gray-500">{money(i.price * i.quantity, order.currency)}</span>
                </li>
              ))}
            </ul>
            {order.codFee > 0 && <p className="flex justify-between text-gray-500"><span>Cash on delivery fee</span><span>{money(order.codFee, order.currency)}</span></p>}
            <div className="text-xs text-gray-500 pt-2">Payment</div>
            <p className="text-gray-300">{paymentText(order)}</p>
            <div className="text-xs text-gray-500 pt-2">Deliver to</div>
            <p className="text-gray-300 leading-relaxed">
              {[a.name, a.street, a.city, a.postcode, a.country].filter(Boolean).join(', ')}
              {a.phone && <><br />{a.phone}</>}
            </p>
            <div className="text-xs text-gray-500 pt-2">Customer email</div>
            <p className="text-gray-300">{order.buyerEmail || 'Not given'}</p>
            {order.paymentId && <p className="text-xs text-gray-600 font-mono">{order.paymentProvider === 'razorpay' ? 'Razorpay' : 'PayPal'} payment {order.paymentId}</p>}
          </div>

          {canUpdate ? (
            <div className="space-y-3">
              <div className="text-xs text-gray-500">Update the order</div>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
                {NEXT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <input className={inputClass} placeholder="Tracking number (optional)" value={tracking} onChange={(e) => setTracking(e.target.value)} />
              <input className={inputClass} placeholder="Courier, e.g. Royal Mail (optional)" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
              <label className="flex items-center gap-2 text-sm text-gray-400">
                <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="accent-[#D4AF37]" />
                Email the customer about this change
              </label>
              <div className="flex flex-wrap gap-3">
                <button onClick={save} disabled={busy} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
                  {busy && <RefreshCcw size={14} className="animate-spin" />} Save
                </button>
                {order.supplierOrderId && !order.trackingNumber && (
                  <button onClick={syncCJ} disabled={busy} className={cn(buttonClass, 'border border-white/10 text-gray-300 hover:bg-white/5')}>
                    <Truck size={14} /> Get tracking from CJ
                  </button>
                )}
              </div>
              {message && <Notice tone={message.tone}>{message.text}</Notice>}
            </div>
          ) : (
            <Notice>This checkout was started but never paid, so there is nothing to send.</Notice>
          )}
        </div>
      )}
    </li>
  );
}

export default function Orders() {
  const { orders, loading, error } = useAllOrders();
  const [showUnpaid, setShowUnpaid] = useState(false);
  const [filter, setFilter] = useState<'all' | 'todo'>('todo');

  const shown = orders
    .filter((o) => showUnpaid || o.status !== 'PENDING')
    .filter((o) => filter === 'all' || ['PAID', 'CONFIRMED', 'PROCESSING'].includes(o.status));

  if (error) return <Notice tone="error">{error}</Notice>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {(['todo', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn(buttonClass, 'border', filter === f ? 'border-white bg-white text-black' : 'border-white/10 text-gray-400 hover:text-white')}>
            {f === 'todo' ? 'To send' : 'All orders'}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-gray-500">
          <input type="checkbox" checked={showUnpaid} onChange={(e) => setShowUnpaid(e.target.checked)} className="accent-[#D4AF37]" />
          Show unpaid checkouts
        </label>
      </div>
      <Card className="p-0 overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-gray-500">Loading orders...</p>
        ) : shown.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">{filter === 'todo' ? 'Nothing waiting to be sent.' : 'No orders yet.'}</p>
        ) : (
          <ul className="divide-y divide-white/5">{shown.map((o) => <OrderRow key={o.id} order={o} />)}</ul>
        )}
      </Card>
    </div>
  );
}
