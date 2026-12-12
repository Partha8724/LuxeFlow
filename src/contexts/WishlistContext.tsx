import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';

interface WishlistContextType {
  ids: string[];
  has: (productId: string) => boolean;
  toggle: (productId: string) => void;
}

const WishlistContext = createContext<WishlistContextType>({ ids: [], has: () => false, toggle: () => {} });
export const useWishlist = () => useContext(WishlistContext);

const STORAGE_KEY = 'luxe_wishlist_v1';

function loadLocal(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Saved items. Kept in the browser, and in Firestore (wishlists/{uid}) once signed in. */
export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [ids, setIds] = useState<string[]>(loadLocal);
  const [syncedUid, setSyncedUid] = useState<string | null>(null);

  // On sign-in, merge the browser list with the saved account list.
  useEffect(() => {
    if (!user) { setSyncedUid(null); return; }
    getDoc(doc(db, 'wishlists', user.uid))
      .then((snap) => {
        const remote: string[] = snap.data()?.productIds ?? [];
        setIds((local) => Array.from(new Set([...remote, ...local])));
        setSyncedUid(user.uid);
      })
      .catch((e) => console.error('Wishlist load failed', e));
  }, [user]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    if (user && syncedUid === user.uid) {
      setDoc(doc(db, 'wishlists', user.uid), { productIds: ids }).catch((e) => console.error('Wishlist save failed', e));
    }
  }, [ids, user, syncedUid]);

  const has = (id: string) => ids.includes(id);
  const toggle = (id: string) => setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return <WishlistContext.Provider value={{ ids, has, toggle }}>{children}</WishlistContext.Provider>;
};
