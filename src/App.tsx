import { BrowserRouter as Router, Routes, Route, Link, NavLink, Navigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ShoppingBag, Menu, X, LogOut, AlertCircle, Heart, User as UserIcon } from 'lucide-react';
import { useState, useEffect, lazy, Suspense, type ReactElement } from 'react';

import Landing from './pages/Landing';
// Every page except the home page loads when first visited, so the first load is light.
const Shop = lazy(() => import('./pages/Shop'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Saved = lazy(() => import('./pages/Saved'));
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'));
const Orders = lazy(() => import('./pages/Orders'));
const About = lazy(() => import('./pages/About'));
const Auth = lazy(() => import('./pages/Auth'));
const Profile = lazy(() => import('./pages/Profile'));
const Track = lazy(() => import('./pages/Track'));
const Contact = lazy(() => import('./pages/Contact'));
const ShippingPage = lazy(() => import('./pages/Legal').then((m) => ({ default: m.ShippingPage })));
const ReturnsPage = lazy(() => import('./pages/Legal').then((m) => ({ default: m.ReturnsPage })));
const PrivacyPage = lazy(() => import('./pages/Legal').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/Legal').then((m) => ({ default: m.TermsPage })));

/** A short fade as each page appears, so moving around the store feels calm. */
function PageFade({ children }: { children: ReactElement }) {
  const { pathname } = useLocation();
  return (
    <motion.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading">
      <div className="w-10 h-10 border-2 border-luxury-gold/20 border-t-luxury-gold rounded-full animate-spin" />
    </div>
  );
}
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider, useCart } from './contexts/CartContext';
import { WishlistProvider, useWishlist } from './contexts/WishlistContext';
import { MiniCart } from './components/MiniCart';
import ChatWidget from './components/ChatWidget';
import { SmoothScroll, ScrollProgress } from './components/motion/SmoothScroll';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { cn } from './lib/utils';

function AuthErrorNotification() {
  const { error, clearError } = useAuth();
  const location = useLocation();
  // The sign-in page shows its own errors inline.
  if (location.pathname === '/auth') return null;

  return (
    <AnimatePresence>
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[400] w-full max-w-md px-6"
        >
          <div className="glass p-5 flex items-start gap-4 shadow-2xl">
            <AlertCircle size={18} className="text-luxury-gold shrink-0 mt-0.5" />
            <p className="flex-1 text-sm text-gray-300 leading-relaxed">{error}</p>
            <button onClick={clearError} aria-label="Dismiss" className="text-gray-500 hover:text-white"><X size={16} /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}


/** Only accounts with role ADMIN in Firestore (users/{uid}) can open the store admin. */
function AdminOnly({ children }: { children: ReactElement }) {
  const { user, isAdmin } = useAuth();
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center px-6">
        <UserIcon size={32} className="text-gray-600" />
        <p className="text-gray-400">This area is for the store team only.</p>
        <Link to="/" className="text-sm underline underline-offset-4">Back to the store</Link>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <WishlistProvider>
        <CartProvider>
          <Router>
            <SmoothScroll />
            <ScrollProgress />
            <div className="min-h-screen bg-luxury-black text-white selection:bg-luxury-gold/30 selection:text-white antialiased">
              <SiteHeader />
              <MiniCart />
              <ChatWidget />
              <AuthErrorNotification />
              <main>
                <Suspense fallback={<PageLoader />}>
                <PageFade>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/shop" element={<Shop />} />
                  <Route path="/product/:id" element={<ProductDetail />} />
                  <Route path="/saved" element={<Saved />} />
                  <Route path="/track" element={<Track />} />
                  <Route path="/orders" element={<Orders />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/admin" element={<AdminOnly><SellerDashboard /></AdminOnly>} />
                  {/* Old addresses still work. */}
                  <Route path="/seller" element={<Navigate to="/admin" replace />} />
                  <Route path="/sovereign" element={<Navigate to="/admin" replace />} />
                  <Route path="/discover" element={<Navigate to="/shop" replace />} />
                  <Route path="/influencers" element={<Navigate to="/about" replace />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/shipping" element={<ShippingPage />} />
                  <Route path="/returns" element={<ReturnsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </PageFade>
                </Suspense>
              </main>
              <SiteFooter />
            </div>
          </Router>
        </CartProvider>
      </WishlistProvider>
    </AuthProvider>
  );
}

function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 text-center px-6">
      <p className="text-sm text-luxury-gold">404</p>
      <h1 className="text-5xl md:text-7xl font-display font-bold tracking-[-0.04em]">This page is not here</h1>
      <Link to="/shop" className="bg-luxury-white text-luxury-black px-8 py-4 text-sm font-semibold hover:bg-luxury-gold transition-colors">Go to the shop</Link>
    </div>
  );
}
