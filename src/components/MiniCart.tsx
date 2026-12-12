import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Trash2, ShieldCheck, ArrowRight, ShoppingBag, Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCart, unitPrice, lineName } from '../contexts/CartContext';
import { formatCurrency } from '../lib/utils';
import Checkout from './Checkout';

export function MiniCart() {
  const { cart, isCartOpen, toggleCart, setCartOpen, removeFromCart, updateQuantity, cartTotal } = useCart();
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const openCheckout = () => {
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  return (
    <>
      <AnimatePresence>
        {isCartOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={toggleCart}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90]"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 300 }}
              className="fixed top-0 right-0 h-full w-full sm:w-[460px] bg-graphite-2 border-l border-white/10 z-[100] flex flex-col"
              aria-label="Shopping bag"
            >
              <div className="flex items-center justify-between px-8 py-7 border-b border-white/[0.06]">
                <h2 className="text-2xl font-display font-bold tracking-[-0.03em] text-white tracking-tight">Your bag</h2>
                <button onClick={toggleCart} aria-label="Close bag" className="w-10 h-10 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors">
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-8 py-8 space-y-7">
                {cart.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                    <ShoppingBag size={48} strokeWidth={1} className="text-gray-600" />
                    <p className="text-gray-400">Your bag is empty.</p>
                    <Link to="/shop" onClick={toggleCart} className="px-8 py-3 border border-white/15 text-sm hover:bg-white hover:text-black transition-colors">
                      Browse the collection
                    </Link>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.key} className="flex gap-5">
                      <Link to={`/product/${item.product.id}`} onClick={toggleCart} className="w-24 h-28 overflow-hidden bg-white/[0.03] shrink-0">
                        {item.product.images[0] && <img src={item.product.images[0]} alt={item.product.name} className="w-full h-full object-cover" />}
                      </Link>
                      <div className="flex-1 flex flex-col justify-between py-1">
                        <div className="flex justify-between items-start gap-3">
                          <h3 className="text-base text-white leading-snug">{lineName(item)}</h3>
                          <button onClick={() => removeFromCart(item.key)} aria-label={`Remove ${item.product.name}`} className="text-gray-600 hover:text-red-400 transition-colors p-1">
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <div className="flex items-end justify-between">
                          <div className="flex items-center gap-1 rounded-full border border-white/10">
                            <button onClick={() => updateQuantity(item.key, item.quantity - 1)} aria-label="Decrease quantity" className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-white"><Minus size={13} /></button>
                            <span className="w-6 text-center text-sm">{item.quantity}</span>
                            <button onClick={() => updateQuantity(item.key, item.quantity + 1)} aria-label="Increase quantity" className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-white"><Plus size={13} /></button>
                          </div>
                          <span className="text-base text-white">{formatCurrency(unitPrice(item) * item.quantity, item.product.currency)}</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cart.length > 0 && (
                <div className="px-8 py-7 border-t border-white/10 space-y-5">
                  <div className="flex justify-between items-baseline">
                    <span className="text-gray-400 text-sm">Subtotal</span>
                    <span className="text-2xl font-display text-white">{formatCurrency(cartTotal, cart[0].product.currency)}</span>
                  </div>
                  <button onClick={openCheckout} className="w-full rounded-full bg-luxury-white text-luxury-black py-4 text-sm font-medium hover:bg-luxury-gold hover:text-luxury-black transition-colors flex items-center justify-center gap-2 group">
                    Check out <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                  <p className="text-xs text-gray-500 flex items-center justify-center gap-2"><ShieldCheck size={13} /> Secure payment by PayPal</p>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>{checkoutOpen && <Checkout onClose={() => setCheckoutOpen(false)} />}</AnimatePresence>
    </>
  );
}
