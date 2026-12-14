import { useState } from 'react';
import { RefreshCcw, Truck, ChevronDown, Send, Wallet } from 'lucide-react';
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

function RefundPanel({ order }: { order: any }) {
  const remaining = Math.round((Number(order.total) - (Number(order.refundedAmount) || 0)) * 100) / 100;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(remaining));
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(!['SHIPPED', 'COMPLETED'].includes(order.status));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const provider = order.paymentProvider === 'razorpay' ? 'Razorpay' : 'PayPal';

  const refund = async () => {
    const value = Number(amount);
    if (!window.confirm(`Refund ${money(value, order.currency)} to the customer through ${provider}? This sends real money back and cannot be undone.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.post(`/orders/${encodeURIComponent(order.id)}/refund`, { amount: value, reason, restock });
      setMessage({ tone: 'success', text: `${money(res.data.refunded, order.currency)} refunded through ${provider}. The customer gets an email.` });
      setOpen(false);
    } catch (e) {
      setMessage({ tone: 'error', text: apiError(e, 'The refund did not go through.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-3 border-t border-white/5 space-y-3">
      {!open ? (
        <button onClick={() => setOpen(true)} className={cn(buttonClass, 'border border-red-500/30 text-red-300 hover:bg-red-500/10')}>Refund…</button>
      ) : (
        <>
          <div className="text-xs text-gray-500">Refund through {provider} (up to {money(remaining, order.currency)})</div>
          <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Refund amount" />
          <input className={inputClass} placeholder="Reason (shown to the customer by PayPal)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          <label className="flex items-center gap-2 text-sm text-gray-400">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="accent-[#B8995A]" />
            Put the items back in stock (full refunds only)
          </label>
          <div className="flex gap-3">
            <button onClick={refund} disabled={busy} className={cn(buttonClass, 'bg-red-500/90 text-white hover:bg-red-500')}>
              {busy && <RefreshCcw size={14} className="animate-spin" />} Refund {Number(amount) > 0 ? money(Number(amount), order.currency) : ''}
            </button>
            <button onClick={() => setOpen(false)} className={cn(buttonClass, 'text-gray-400 hover:text-white')}>Cancel</button>
          </div>
        </>
      )}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}

const CJ_STATE: Record<string, string> = {
  sending: 'Sending to CJ…',
  sent: 'At CJ, waiting for payment',
  paid: 'Paid at CJ, being prepared',
  failed: 'Not sent: CJ refused it',
  cancelled: 'Cancelled at CJ',
};

/** Sending an order to CJ, paying for it and following it, from inside the order. */
export function FulfilmentPanel({ order }: { order: any }) {
  const f = order.fulfilment || {};
  const cjOrderId = f.cjOrderId || order.supplierOrderId;
  const cjLines = (order.items || []).filter((i: any) => i.externalId).length;
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [options, setOptions] = useState<{ name: string; priceUsd: number; days: string }[] | null>(null);
  const [choice, setChoice] = useState('');
  const [payNow, setPayNow] = useState(true);
  if (cjLines === 0) return null;

  const act = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ tone: 'success', text: await fn() });
    } catch (e) {
      setMsg({ tone: 'error', text: apiError(e, 'CJ could not be reached.') });
    } finally {
      setBusy(null);
    }
  };

  const quote = () => act('quote', async () => {
    const r = await api.post(`/dropship/orders/${encodeURIComponent(order.id)}/quote`);
    setOptions(r.data.options);
    const preferred = r.data.options.find((o: any) => o.name.toLowerCase() === String(r.data.preferred || '').toLowerCase());
    setChoice((preferred || r.data.options[0])?.name || '');
    return r.data.options.length ? 'Pick a shipping method, then send.' : 'CJ has no shipping method for this address.';
  });
  const send = () => act('send', async () => {
    const r = await api.post(`/dropship/orders/${encodeURIComponent(order.id)}/send`, { logisticName: choice || undefined, pay: payNow });
    setOptions(null);
    return r.data.paid ? `Sent to CJ as ${r.data.cjOrderId} and paid from your CJ balance.` : r.data.payError || `Sent to CJ as ${r.data.cjOrderId}. Pay it to start shipping.`;
  });
  const pay = () => act('pay', async () => {
    const r = await api.post(`/dropship/orders/${encodeURIComponent(order.id)}/pay`);
    return r.data.already ? 'Already paid.' : 'Paid from your CJ balance. CJ will now prepare it.';
  });
  const refresh = () => act('refresh', async () => {
    const r = await api.post(`/dropship/orders/${encodeURIComponent(order.id)}/refresh`);
    return r.data.changed === 'SHIPPED' ? `Shipped. Tracking ${r.data.trackingNumber} added and the customer emailed.`
      : r.data.changed === 'COMPLETED' ? 'Delivered. The order is marked complete.'
      : `CJ status: ${r.data.cjStatus || 'unknown'}${r.data.trackingNumber ? `, tracking ${r.data.trackingNumber}` : ', no tracking number yet'}.`;
  });

  const canSend = !cjOrderId && ['PAID', 'CONFIRMED', 'PROCESSING'].includes(order.status) && f.state !== 'sending';
  const state = cjOrderId ? (f.state === 'failed' ? 'sent' : f.state || 'sent') : f.state;

  return (
    <div className="md:col-span-2 border-t border-white/5 pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <span className="text-xs text-gray-500 mr-2">CJ Dropshipping</span>
          <span className={cn(state === 'failed' ? 'text-red-300' : state === 'paid' ? 'text-green-400' : 'text-gray-300')}>
            {state ? CJ_STATE[state] || state : `${cjLines} item${cjLines > 1 ? 's' : ''} to send to CJ`}
          </span>
          {f.cjStatus && <span className="text-xs text-gray-600"> · CJ says {f.cjStatus}</span>}
        </div>
        {cjOrderId && <span className="text-xs text-gray-600 font-mono">CJ order {cjOrderId}{f.logisticName ? ` · ${f.logisticName}` : ''}{f.shippingUsd != null ? ` · $${Number(f.shippingUsd).toFixed(2)} shipping` : ''}</span>}
      </div>
      {f.error && !cjOrderId && <Notice tone="error">{f.error}</Notice>}
      {f.payError && f.state !== 'paid' && <Notice tone="error">{f.payError}</Notice>}

      {options && (
        <div className="space-y-2">
          {options.map((o) => (
            <label key={o.name} className="flex items-center gap-3 text-sm text-gray-300 cursor-pointer">
              <input type="radio" name={`ship-${order.id}`} checked={choice === o.name} onChange={() => setChoice(o.name)} className="accent-[#B8995A]" />
              <span className="flex-1">{o.name}</span>
              <span className="text-gray-500">{o.days ? `${o.days} days` : ''}</span>
              <span className="w-16 text-right text-white">${o.priceUsd.toFixed(2)}</span>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm text-gray-400 pt-1">
            <input type="checkbox" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} className="accent-[#B8995A]" />
            Pay from my CJ balance now
          </label>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {canSend && !options && (
          <button onClick={quote} disabled={!!busy} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
            {busy === 'quote' && <RefreshCcw size={14} className="animate-spin" />} <Send size={14} /> {f.state === 'failed' ? 'Try sending to CJ again' : 'Send to CJ'}
          </button>
        )}
        {canSend && options && options.length > 0 && (
          <button onClick={send} disabled={!!busy || !choice} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
            {busy === 'send' && <RefreshCcw size={14} className="animate-spin" />} Send with {choice}
          </button>
        )}
        {cjOrderId && f.state !== 'paid' && f.state !== 'cancelled' && (
          <button onClick={pay} disabled={!!busy} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
            {busy === 'pay' && <RefreshCcw size={14} className="animate-spin" />} <Wallet size={14} /> Pay CJ from balance
          </button>
        )}
        {cjOrderId && (
          <button onClick={refresh} disabled={!!busy} className={cn(buttonClass, 'border border-white/10 text-gray-300 hover:bg-white/5')}>
            {busy === 'refresh' && <RefreshCcw size={14} className="animate-spin" />} <Truck size={14} /> Check CJ for tracking
          </button>
        )}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  );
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
    if (status === 'CANCELLED' && !window.confirm(order.paymentProvider === 'cod' ? 'Cancel this cash on delivery order?' : 'Cancel this order? This only changes its status. To send money back, use Refund below.')) return;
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

  const date = orderDate(order);
  const a = order.shippingAddress || {};
  const canUpdate = order.status !== 'PENDING' && order.status !== 'REFUNDED';
  const refunded = Number(order.refundedAmount) || 0;
  const canRefund = order.paymentProvider !== 'cod' && !!order.paymentId && !!order.paidAt && refunded < Number(order.total);

  return (
    <li className="p-4">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-4 text-left">
        <div className="flex-1 min-w-0">
          <div className="text-sm text-white truncate">{a.name || order.buyerEmail || 'Customer'}</div>
          <div className="text-xs text-gray-500 mt-0.5 font-mono truncate">{order.id}{date && ` · ${date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`}</div>
        </div>
        <span className={cn('hidden sm:inline-block border px-3 py-1 text-xs',
          order.status === 'REFUNDED' || order.status === 'CANCELLED' ? 'border-red-500/30 text-red-300' :
          ['PAID', 'CONFIRMED', 'PROCESSING'].includes(order.status) ? 'border-luxury-gold/40 text-luxury-gold' :
          order.status === 'SHIPPED' || order.status === 'COMPLETED' ? 'border-green-500/30 text-green-400' :
          'border-white/15 text-gray-500')}>{statusLabel(order.status)}</span>
        <span className="text-sm text-white w-24 text-right">{money(Number(order.total), order.currency)}</span>
        <ChevronDown size={16} className={cn('text-gray-500 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="mt-4 grid md:grid-cols-2 gap-6 bg-white/[0.02] border border-white/5 p-5">
          <div className="space-y-3 text-sm">
            <div className="text-xs text-gray-500">Items</div>
            <ul className="space-y-1.5">
              {(order.items || []).map((i: any) => (
                <li key={`${i.productId}-${i.variantId || ''}`} className="flex justify-between gap-4">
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
              {[a.name, a.street, a.city, a.state, a.postcode, a.country].filter(Boolean).join(', ')}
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
                <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="accent-[#B8995A]" />
                Email the customer about this change
              </label>
              <div className="flex flex-wrap gap-3">
                <button onClick={save} disabled={busy} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white')}>
                  {busy && <RefreshCcw size={14} className="animate-spin" />} Save
                </button>
              </div>
              {message && <Notice tone={message.tone}>{message.text}</Notice>}
              {canRefund && <RefundPanel order={order} />}
              {refunded > 0 && <p className="text-xs text-gray-500">Refunded so far: {money(refunded, order.currency)}</p>}
            </div>
          ) : order.status === 'REFUNDED' ? (
            <Notice>Refunded in full ({money(refunded, order.currency)}).</Notice>
          ) : (
            <Notice>This checkout was started but never paid, so there is nothing to send.</Notice>
          )}
          {order.status !== 'PENDING' && <FulfilmentPanel order={order} />}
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
          <input type="checkbox" checked={showUnpaid} onChange={(e) => setShowUnpaid(e.target.checked)} className="accent-[#B8995A]" />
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
