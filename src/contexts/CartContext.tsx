import React, { createContext, useContext, useEffect, useState } from 'react';
import { Product, ProductVariant } from '../types';

export interface CartItem {
  /** Product id, plus the option id when the product has options. */
  key: string;
  product: Product;
  variant?: ProductVariant;
  quantity: number;
}

export const lineKey = (productId: string, variantId?: string) => (variantId ? `${productId}::${variantId}` : productId);
/** Price of one unit of this line: the option's own price when it has one. */
export const unitPrice = (item: Pick<CartItem, 'product' | 'variant'>) => item.variant?.price ?? item.product.price;
/** Name shown in the bag and at checkout, with the chosen option. */
export const lineName = (item: Pick<CartItem, 'product' | 'variant'>) => (item.variant ? `${item.product.name} (${item.variant.name})` : item.product.name);

interface CartContextType {
  cart: CartItem[];
  isCartOpen: boolean;
  addToCart: (product: Product, variant?: ProductVariant) => void;
  removeFromCart: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  clearCart: () => void;
  toggleCart: () => void;
  setCartOpen: (open: boolean) => void;
  cartTotal: number;
}

const STORAGE_KEY = 'luxe_cart_v1';

const CartContext = createContext<CartContextType>({
  cart: [],
  isCartOpen: false,
  addToCart: () => {},
  removeFromCart: () => {},
  updateQuantity: () => {},
  clearCart: () => {},
  toggleCart: () => {},
  setCartOpen: () => {},
  cartTotal: 0,
});

export const useCart = () => useContext(CartContext);

function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i) => i?.product?.id && i.quantity > 0)
      // Bags saved before options existed have no key yet.
      .map((i) => ({ ...i, key: i.key || lineKey(i.product.id, i.variant?.id) }));
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(loadCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      /* private browsing: the bag still works for this visit */
    }
  }, [cart]);

  const addToCart = (product: Product, variant?: ProductVariant) => {
    const key = lineKey(product.id, variant?.id);
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) => (item.key === key ? { ...item, quantity: Math.min(item.quantity + 1, 20) } : item));
      }
      return [...prev, { key, product, variant, quantity: 1 }];
    });
    setIsCartOpen(true);
  };

  const removeFromCart = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const updateQuantity = (key: string, quantity: number) => {
    if (quantity < 1) return removeFromCart(key);
    setCart((prev) => prev.map((item) => (item.key === key ? { ...item, quantity: Math.min(quantity, 20) } : item)));
  };

  const clearCart = () => setCart([]);
  const toggleCart = () => setIsCartOpen((prev) => !prev);

  const cartTotal = cart.reduce((total, item) => total + unitPrice(item) * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{ cart, isCartOpen, addToCart, removeFromCart, updateQuantity, clearCart, toggleCart, setCartOpen: setIsCartOpen, cartTotal }}
    >
      {children}
    </CartContext.Provider>
  );
};
