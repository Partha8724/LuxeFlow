import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, ShieldCheck, Loader2, CheckCircle2, AlertCircle, Smartphone, Banknote } from 'lucide-react';
import { PayPalScriptProvider, PayPalButtons } from '@paypal/react-paypal-js';
import { Link } from 'react-router-dom';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { api, apiError } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useCart, unitPrice, lineName } from '../contexts/CartContext';
import { cn, formatCurrency } from '../lib/utils';
import { ShippingAddress } from '../types';

const PAYPAL_CLIENT_ID = (process as any).env.PAYPAL_CLIENT_ID as string | undefined;

const emptyAddress: ShippingAddress = { name: '', street: '', city: '', state: '', postcode: '', country: '', phone: '' };

const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

/** Loads Razorpay's checkout window once, on demand. */
function loadRazorpay(): Promise<boolean> {
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    // A tag left by an earlier failed load never fires again, so start fresh.
    document.querySelectorAll(`script[src="${RAZORPAY_SCRIPT}"]`).forEach((tag) => tag.remove());
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT;
    script.async = true;
    script.addEventListener('load', () => resolve(Boolean((window as any).Razorpay)));
    script.addEventListener('error', () => {
      script.remove();
      resolve(false);
    });
    document.body.appendChild(script);
  });
}

const cleanPhone = (phone?: string) => (phone || '').replace(/[\s-]/g, '');
const isIndia = (country: string) => /^(india|in|bharat)$/i.test(country.trim());

interface PaymentOptions {
  paypal: boolean;
  razorpay: boolean;
  cod: { limit: number; fee: number } | null;
}

type Method = 'online' | 'cod';

function Field({ label, value, onChange, className = '', autoComplete }: { label: string; value: string; onChange: (v: string) => void; className?: string; autoComplete?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-xs text-gray-500">{label}</span>
      <input
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full bg-white/[0.03] border border-white/10 px-4 py-3 text-sm text-white outline-none focus:border-luxury-gold transition-colors"
      />
    </label>
  );
}

export default function Checkout({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { cart, cartTotal, clearCart } = useCart();
  const [address, setAddress] = useState<ShippingAddress>(emptyAddress);
  const [error, setError] = useState<string | null>(null);
  const [completedOrderId, setCompletedOrderId] = useState<string | null>(null);
  const [options, setOptions] = useState<PaymentOptions | null>(null);
  const [method, setMethod] = useState<Method>('online');
  const [completedMethod, setCompletedMethod] = useState<Method>('online');
  const [busy, setBusy] = useState(false);

  const currency = cart[0]?.product.currency ?? 'GBP';
  const rupees = currency === 'INR';
  const mixedCurrency = cart.some((i) => i.product.currency !== currency);
  const filled = ['name', 'street', 'city', 'postcode', 'country'].every((k) => (address as any)[k]?.trim())
    && (!isIndia(address.country || '') || !!address.state?.trim());

  // Indian deliveries need a 6-digit PIN code and a mobile number for the courier.
  const addressProblem = !filled
    ? 'Fill in your delivery address to continue to payment.'
    : rupees && isIndia(address.country) && !/^[1-9][0-9]{5}$/.test(address.postcode.replace(/\s/g, ''))
      ? 'Please enter a valid 6-digit PIN code.'
      : rupees && !/^(\+?91|0)?[6-9][0-9]{9}$/.test(cleanPhone(address.phone))
        ? 'Please add a 10-digit mobile number so the courier can reach you.'
        : null;

  const codAllowed = Boolean(
    rupees && options?.cod && isIndia(address.country || 'India') && cartTotal + options.cod.fee <= options.cod.limit,
  );
  const codFee = method === 'cod' && options?.cod ? options.cod.fee : 0;
  const onlineReady = rupees ? Boolean(options?.razorpay) : Boolean(options?.paypal && PAYPAL_CLIENT_ID);
  const anyMethod = onlineReady || codAllowed;

  // Fall back to whichever method is actually available.
  useEffect(() => {
    if (!options) return;
    if (method === 'cod' && !codAllowed && onlineReady) setMethod('online');
    if (method === 'online' && !onlineReady && codAllowed) setMethod('cod');
  }, [options, codAllowed, onlineReady, method]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Ask the server which payment methods are set up, so we never show a broken button.
  useEffect(() => {
    api.get('/health')
      .then((res) => {
        const services = res.data?.services || {};
        setOptions({ paypal: Boolean(services.payments), razorpay: Boolean(services.razorpay), cod: services.cod || null });
      })
      .catch(() => setOptions({ paypal: false, razorpay: false, cod: null }));
  }, []);

  // Prefill the delivery address from the customer's saved profile.
  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'profiles', user.uid))
      .then((snap) => {
        const data = snap.data();
        setAddress((prev) => ({
          ...prev,
          name: data?.name || user.displayName || '',
          phone: data?.phone || '',
          street: data?.address?.street || '',
          city: data?.address?.city || '',
          state: data?.address?.state || '',
          postcode: data?.address?.postcode || '',
          country: data?.address?.country || (rupees ? 'India' : ''),
        }));
      })
      .catch(() => setAddress((prev) => ({ ...prev, name: user.displayName || '' })));
  }, [user]);

  const set = (key: keyof ShippingAddress) => (v: string) => setAddress((a) => ({ ...a, [key]: v }));

  const items = () => cart.map((i) => ({ productId: i.product.id, variantId: i.variant?.id, quantity: i.quantity }));

  // Remember the address for next time.
  const rememberAddress = () => {
    if (!user) return;
    setDoc(doc(db, 'profiles', user.uid), {
      name: address.name,
      phone: address.phone || '',
      email: user.email || '',
      address: { street: address.street, city: address.city, state: address.state || '', postcode: address.postcode, country: address.country },
    }, { merge: true }).catch(() => {});
  };

  const finish = (orderId: string, how: Method) => {
    clearCart();
    setCompletedMethod(how);
    setCompletedOrderId(orderId);
  };

  const payWithRazorpay = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!(await loadRazorpay())) throw new Error('The payment window could not load. Check your connection and try again.');
      const res = await api.post('/razorpay/create-order', { items: items(), shippingAddress: address });
      rememberAddress();
      const { orderId, amount, keyId, storeName } = res.data;
      const Razorpay = (window as any).Razorpay;
      const checkout = new Razorpay({
        key: keyId,
        amount,
        currency: 'INR',
        name: storeName,
        description: `Order of ${cart.length} ${cart.length === 1 ? 'item' : 'items'}`,
        order_id: orderId,
        prefill: { name: address.name, email: user?.email || '', contact: cleanPhone(address.phone) },
        theme: { color: '#D4AF37' },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (response: any) => {
          try {
            await api.post('/razorpay/verify', response);
            finish(orderId, 'online');
          } catch (err) {
            setError(apiError(err, 'We could not confirm your payment yet. If money left your account, your order will be confirmed automatically. Check My orders in a few minutes.'));
          } finally {
            setBusy(false);
          }
        },
      });
      checkout.on('payment.failed', (response: any) => {
        setError(response?.error?.description || 'The payment did not go through. You have not been charged.');
      });
      checkout.open();
    } catch (err) {
      setError(apiError(err, 'We could not start the payment.'));
      setBusy(false);
    }
  };

  const placeCodOrder = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.post('/orders/cod', { items: items(), shippingAddress: address });
      rememberAddress();
      finish(res.data.id, 'cod');
    } catch (err) {
      setError(apiError(err, 'We could not place your order.'));
    } finally {
      setBusy(false);
    }
  };

  if (completedOrderId) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[300] bg-luxury-black flex flex-col items-center justify-center p-8 text-center">
        <CheckCircle2 size={56} className="text-luxury-gold mb-8" strokeWidth={1.25} />
        <h2 className="text-4xl md:text-5xl font-display font-bold tracking-[-0.03em] mb-4">Thank you for your order.</h2>
        <p className="text-gray-400 text-sm mb-2">
          {completedMethod === 'cod'
            ? 'Your order is confirmed. Please keep the amount ready to pay when it is delivered.'
            : 'Your payment went through and your order is confirmed.'}
        </p>
        <p className="text-gray-500 text-xs mb-12 font-mono">Order number {completedOrderId}</p>
        <div className="flex flex-col sm:flex-row gap-4">
          <Link to={`/track?order=${completedOrderId}`} onClick={onClose} className="px-10 py-4 bg-luxury-white text-luxury-black text-sm font-medium hover:bg-luxury-gold hover:text-luxury-black transition-colors">
            Track your order
          </Link>
          <button onClick={onClose} className="px-10 py-4 border border-white/20 text-sm hover:bg-white/10 transition-colors">
            Continue shopping
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] bg-luxury-black/95 backdrop-blur-xl overflow-y-auto">
      <button onClick={onClose} aria-label="Close checkout" className="fixed top-6 right-6 z-10 w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/15 transition-colors">
        <X size={18} />
      </button>

      <div className="max-w-5xl mx-auto px-6 py-20 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-12">
        <div>
          <h2 className="text-4xl md:text-5xl font-display font-bold tracking-[-0.03em] mb-2">Checkout</h2>
          <p className="text-gray-500 text-sm mb-10">{rupees ? 'Pay securely by UPI, card or net banking.' : 'Secure payment by PayPal or card.'}</p>

          {!user ? (
            <div className="border border-white/10 bg-white/[0.02] p-10 text-center">
              <p className="text-gray-300 mb-6">Please sign in to place your order. Your bag will be saved.</p>
              <Link to="/auth" onClick={onClose} className="inline-block px-10 py-4 bg-luxury-white text-luxury-black text-sm font-medium hover:bg-luxury-gold hover:text-luxury-black transition-colors">
                Sign in or create an account
              </Link>
            </div>
          ) : (
            <>
              <h3 className="text-sm text-gray-400 mb-6">Delivery address</h3>
              <div className="grid grid-cols-2 gap-5 mb-12">
                <Field label="Full name" value={address.name} onChange={set('name')} className="col-span-2" autoComplete="name" />
                <Field label="Street address" value={address.street} onChange={set('street')} className="col-span-2" autoComplete="street-address" />
                <Field label="City" value={address.city} onChange={set('city')} autoComplete="address-level2" />
                <Field label={isIndia(address.country || '') ? 'State' : 'State or county'} value={address.state || ''} onChange={set('state')} autoComplete="address-level1" />
                <Field label={rupees ? 'PIN code' : 'Postcode'} value={address.postcode} onChange={set('postcode')} autoComplete="postal-code" />
                <Field label="Country" value={address.country} onChange={set('country')} autoComplete="country-name" />
                <Field label={rupees ? 'Mobile number (for the courier)' : 'Phone (for the courier)'} value={address.phone || ''} onChange={set('phone')} autoComplete="tel" />
              </div>

              {error && (
                <div className="mb-6 flex items-start gap-3 border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" /> {error}
                </div>
              )}

              {mixedCurrency ? (
                <p className="text-sm text-amber-300">Your bag has items priced in different currencies. Please buy them in separate orders.</p>
              ) : options === null ? (
                <div className="flex items-center gap-3 text-gray-500 text-sm"><Loader2 className="animate-spin" size={16} /> Preparing secure payment…</div>
              ) : !anyMethod ? (
                <div className="border border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                  Online payment isn't available right now. Please try again later.
                </div>
              ) : addressProblem ? (
                <p className="text-sm text-gray-500">{addressProblem}</p>
              ) : rupees ? (
                <div className="space-y-4">
                  <h3 className="text-sm text-gray-400">How would you like to pay?</h3>
                  {onlineReady && (
                    <MethodOption
                      selected={method === 'online'}
                      onSelect={() => setMethod('online')}
                      icon={<Smartphone size={18} />}
                      title="UPI, card or net banking"
                      detail="Google Pay, PhonePe, Paytm, any UPI app, cards, net banking and wallets."
                    />
                  )}
                  {options.cod && (
                    <MethodOption
                      selected={method === 'cod'}
                      onSelect={() => codAllowed && setMethod('cod')}
                      disabled={!codAllowed}
                      icon={<Banknote size={18} />}
                      title="Cash on delivery"
                      detail={codAllowed
                        ? `Pay when your order arrives.${options.cod.fee ? ` Extra fee ${formatCurrency(options.cod.fee, 'INR')}.` : ''}`
                        : `Available on orders up to ${formatCurrency(options.cod.limit, 'INR')} delivered in India.`}
                    />
                  )}
                  <button
                    onClick={method === 'cod' ? placeCodOrder : payWithRazorpay}
                    disabled={busy}
                    className="w-full mt-2 flex items-center justify-center gap-2 px-10 py-4 bg-luxury-white text-luxury-black text-sm font-medium hover:bg-luxury-gold hover:text-luxury-black transition-colors disabled:opacity-50"
                  >
                    {busy && <Loader2 className="animate-spin" size={16} />}
                    {method === 'cod'
                      ? `Place order, pay ${formatCurrency(cartTotal + codFee, 'INR')} on delivery`
                      : `Pay ${formatCurrency(cartTotal, 'INR')}`}
                  </button>
                </div>
              ) : (
                <PayPalScriptProvider options={{ clientId: PAYPAL_CLIENT_ID!, currency, intent: 'capture' }}>
                  <PayPalButtons
                    style={{ layout: 'vertical', shape: 'pill', color: 'black', label: 'pay' }}
                    forceReRender={[currency, cartTotal]}
                    createOrder={async () => {
                      setError(null);
                      try {
                        const res = await api.post('/paypal/create-order', { items: items(), shippingAddress: address });
                        rememberAddress();
                        return res.data.id;
                      } catch (err) {
                        const msg = apiError(err, 'We could not start the payment.');
                        setError(msg);
                        throw new Error(msg);
                      }
                    }}
                    onApprove={async (data) => {
                      try {
                        await api.post('/paypal/capture-order', { orderID: data.orderID });
                        finish(data.orderID, 'online');
                      } catch (err) {
                        setError(apiError(err, 'Your payment could not be completed. You have not been charged.'));
                      }
                    }}
                    onError={(err) => {
                      console.error('PayPal error', err);
                      setError((prev) => prev || 'The payment window closed with an error. Please try again.');
                    }}
                  />
                </PayPalScriptProvider>
              )}
            </>
          )}
        </div>

        <aside className="border border-white/10 bg-white/[0.02] p-8 h-fit lg:sticky lg:top-20">
          <h3 className="text-sm text-gray-400 mb-6">Your bag</h3>
          <ul className="space-y-5 mb-8">
            {cart.map((item) => (
              <li key={item.key} className="flex gap-4 items-center">
                <div className="w-16 h-16 overflow-hidden bg-white/5 shrink-0">
                  {item.product.images[0] && <img src={item.product.images[0]} alt={item.product.name} className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{lineName(item)}</p>
                  <p className="text-xs text-gray-500">Qty {item.quantity}</p>
                </div>
                <span className="text-sm text-white">{formatCurrency(unitPrice(item) * item.quantity, item.product.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-white/10 pt-6 space-y-2 text-sm">
            <div className="flex justify-between text-gray-400"><span>Subtotal</span><span>{formatCurrency(cartTotal, currency)}</span></div>
            <div className="flex justify-between text-gray-400"><span>Delivery</span><span>Included</span></div>
            {codFee > 0 && <div className="flex justify-between text-gray-400"><span>Cash on delivery fee</span><span>{formatCurrency(codFee, currency)}</span></div>}
            <div className="flex justify-between text-white text-lg pt-3"><span>Total</span><span>{formatCurrency(cartTotal + codFee, currency)}</span></div>
            {rupees && <p className="text-xs text-gray-500">Inclusive of all taxes</p>}
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-gray-500">
            <ShieldCheck size={14} className="text-luxury-gold" />
            {rupees ? 'Online payments are handled by Razorpay.' : 'Payment handled by PayPal.'} We never see your card details.
          </p>
        </aside>
      </div>
    </motion.div>
  );
}

function MethodOption({ selected, onSelect, disabled = false, icon, title, detail }: {
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  icon: any;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'w-full flex items-start gap-4 border p-5 text-left transition-colors',
        selected && !disabled ? 'border-luxury-gold bg-luxury-gold/5' : 'border-white/10 bg-white/[0.02] hover:border-white/25',
        disabled && 'opacity-50 cursor-not-allowed hover:border-white/10',
      )}
    >
      <span className={cn('mt-0.5', selected && !disabled ? 'text-luxury-gold' : 'text-gray-400')}>{icon}</span>
      <span>
        <span className="block text-sm text-white">{title}</span>
        <span className="block text-xs text-gray-500 mt-1">{detail}</span>
      </span>
    </button>
  );
}
