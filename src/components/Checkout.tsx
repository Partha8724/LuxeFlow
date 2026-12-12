import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, ShieldCheck, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { PayPalScriptProvider, PayPalButtons } from '@paypal/react-paypal-js';
import { Link } from 'react-router-dom';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { api, apiError } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { formatCurrency } from '../lib/utils';
import { ShippingAddress } from '../types';

const PAYPAL_CLIENT_ID = (process as any).env.PAYPAL_CLIENT_ID as string | undefined;

const emptyAddress: ShippingAddress = { name: '', street: '', city: '', postcode: '', country: '', phone: '' };

function Field({ label, value, onChange, className = '', autoComplete }: { label: string; value: string; onChange: (v: string) => void; className?: string; autoComplete?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-[10px] uppercase tracking-[0.25em] text-gray-500">{label}</span>
      <input
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-luxury-gold transition-colors"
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
  const [paymentsReady, setPaymentsReady] = useState<boolean | null>(null);

  const currency = cart[0]?.product.currency ?? 'GBP';
  const mixedCurrency = cart.some((i) => i.product.currency !== currency);
  const addressComplete = ['name', 'street', 'city', 'postcode', 'country'].every((k) => (address as any)[k]?.trim());

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Ask the server whether payments are configured, so we never show a broken button.
  useEffect(() => {
    api.get('/health')
      .then((res) => setPaymentsReady(Boolean(res.data?.services?.payments) && Boolean(PAYPAL_CLIENT_ID)))
      .catch(() => setPaymentsReady(false));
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
          postcode: data?.address?.postcode || '',
          country: data?.address?.country || '',
        }));
      })
      .catch(() => setAddress((prev) => ({ ...prev, name: user.displayName || '' })));
  }, [user]);

  const set = (key: keyof ShippingAddress) => (v: string) => setAddress((a) => ({ ...a, [key]: v }));

  if (completedOrderId) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[300] bg-luxury-black flex flex-col items-center justify-center p-8 text-center">
        <CheckCircle2 size={56} className="text-luxury-gold mb-8" strokeWidth={1.25} />
        <h2 className="text-4xl md:text-5xl font-display font-light mb-4">Thank you for your order.</h2>
        <p className="text-gray-400 text-sm mb-2">Your payment went through and your order is confirmed.</p>
        <p className="text-gray-500 text-xs mb-12 font-mono">Order number {completedOrderId}</p>
        <div className="flex flex-col sm:flex-row gap-4">
          <Link to={`/track?order=${completedOrderId}`} onClick={onClose} className="px-10 py-4 rounded-full bg-white text-black text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">
            Track your order
          </Link>
          <button onClick={onClose} className="px-10 py-4 rounded-full border border-white/20 text-sm hover:bg-white/10 transition-colors">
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
          <h2 className="text-4xl md:text-5xl font-display font-light mb-2">Checkout</h2>
          <p className="text-gray-500 text-sm mb-10">Secure payment by PayPal or card.</p>

          {!user ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-10 text-center">
              <p className="text-gray-300 mb-6">Please sign in to place your order. Your bag will be saved.</p>
              <Link to="/auth" onClick={onClose} className="inline-block px-10 py-4 rounded-full bg-white text-black text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">
                Sign in or create an account
              </Link>
            </div>
          ) : (
            <>
              <h3 className="text-xs uppercase tracking-[0.3em] text-gray-400 mb-6">Delivery address</h3>
              <div className="grid grid-cols-2 gap-5 mb-12">
                <Field label="Full name" value={address.name} onChange={set('name')} className="col-span-2" autoComplete="name" />
                <Field label="Street address" value={address.street} onChange={set('street')} className="col-span-2" autoComplete="street-address" />
                <Field label="City" value={address.city} onChange={set('city')} autoComplete="address-level2" />
                <Field label="Postcode" value={address.postcode} onChange={set('postcode')} autoComplete="postal-code" />
                <Field label="Country" value={address.country} onChange={set('country')} autoComplete="country-name" />
                <Field label="Phone (for the courier)" value={address.phone || ''} onChange={set('phone')} autoComplete="tel" />
              </div>

              {error && (
                <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" /> {error}
                </div>
              )}

              {mixedCurrency ? (
                <p className="text-sm text-amber-300">Your bag has items priced in different currencies. Please buy them in separate orders.</p>
              ) : paymentsReady === null ? (
                <div className="flex items-center gap-3 text-gray-500 text-sm"><Loader2 className="animate-spin" size={16} /> Preparing secure payment…</div>
              ) : !paymentsReady ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                  Online payment isn't available right now. Please try again later.
                </div>
              ) : !addressComplete ? (
                <p className="text-sm text-gray-500">Fill in your delivery address to continue to payment.</p>
              ) : (
                <PayPalScriptProvider options={{ clientId: PAYPAL_CLIENT_ID!, currency, intent: 'capture' }}>
                  <PayPalButtons
                    style={{ layout: 'vertical', shape: 'pill', color: 'black', label: 'pay' }}
                    forceReRender={[currency, cartTotal]}
                    createOrder={async () => {
                      setError(null);
                      try {
                        const res = await api.post('/paypal/create-order', {
                          items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
                          shippingAddress: address,
                        });
                        // Remember the address for next time.
                        setDoc(doc(db, 'profiles', user.uid), {
                          name: address.name,
                          phone: address.phone || '',
                          email: user.email || '',
                          address: { street: address.street, city: address.city, postcode: address.postcode, country: address.country },
                        }, { merge: true }).catch(() => {});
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
                        clearCart();
                        setCompletedOrderId(data.orderID);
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

        <aside className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 h-fit lg:sticky lg:top-20">
          <h3 className="text-xs uppercase tracking-[0.3em] text-gray-400 mb-6">Your bag</h3>
          <ul className="space-y-5 mb-8">
            {cart.map((item) => (
              <li key={item.product.id} className="flex gap-4 items-center">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/5 shrink-0">
                  {item.product.images[0] && <img src={item.product.images[0]} alt={item.product.name} className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{item.product.name}</p>
                  <p className="text-xs text-gray-500">Qty {item.quantity}</p>
                </div>
                <span className="text-sm text-white">{formatCurrency(item.product.price * item.quantity, item.product.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-white/10 pt-6 space-y-2 text-sm">
            <div className="flex justify-between text-gray-400"><span>Subtotal</span><span>{formatCurrency(cartTotal, currency)}</span></div>
            <div className="flex justify-between text-gray-400"><span>Delivery</span><span>Included</span></div>
            <div className="flex justify-between text-white text-lg pt-3"><span>Total</span><span>{formatCurrency(cartTotal, currency)}</span></div>
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-gray-500"><ShieldCheck size={14} className="text-luxury-gold" /> Payment handled by PayPal. We never see your card details.</p>
        </aside>
      </div>
    </motion.div>
  );
}
