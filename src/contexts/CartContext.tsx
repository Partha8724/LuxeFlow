import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Product } from '../types';
import { findProduct } from '../data/catalog';

export interface CartItem {
  product: Product;
  quantity: number;
}

export const MAX_QTY_PER_ITEM = 10;
const STORAGE_KEY = 'luxe_cart_v1';

interface CartContextType {
  cart: CartItem[];
  isCartOpen: boolean;
  addToCart: (product: Product) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  toggleCart: () => void;
  closeCart: () => void;
  cartTotal: number;
  cartCount: number;
  cartCurrency: Product['currency'];
}

const CartContext = createContext<CartContextType | null>(null);

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
};

/** Load the saved cart, re-hydrating products from the catalog so stale prices never survive. */
function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const saved: { id: string; quantity: number }[] = JSON.parse(raw);
    return saved.flatMap(({ id, quantity }) => {
      const product = findProduct(id);
      const qty = Math.min(Math.max(1, Math.floor(Number(quantity) || 1)), MAX_QTY_PER_ITEM);
      return product && product.status === 'active' ? [{ product, quantity: qty }] : [];
    });
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(loadCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart.map(i => ({ id: i.product.id, quantity: i.quantity }))));
    } catch {
      /* storage can be unavailable (private mode); the cart still works in memory */
    }
  }, [cart]);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        return prev.map(item =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(item.quantity + 1, MAX_QTY_PER_ITEM) }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setIsCartOpen(true);
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity < 1) return removeFromCart(productId);
    setCart(prev => prev.map(item =>
      item.product.id === productId ? { ...item, quantity: Math.min(quantity, MAX_QTY_PER_ITEM) } : item
    ));
  };

  const clearCart = () => setCart([]);
  const toggleCart = () => setIsCartOpen(prev => !prev);
  const closeCart = () => setIsCartOpen(false);

  const value = useMemo(() => ({
    cart,
    isCartOpen,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    toggleCart,
    closeCart,
    cartTotal: cart.reduce((total, item) => total + item.product.price * item.quantity, 0),
    cartCount: cart.reduce((n, item) => n + item.quantity, 0),
    cartCurrency: cart[0]?.product.currency ?? 'GBP',
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [cart, isCartOpen]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
