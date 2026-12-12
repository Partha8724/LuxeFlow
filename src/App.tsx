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
          <div className="glass rounded-2xl p-5 flex items-start gap-4 shadow-2xl">
            <AlertCircle size={18} className="text-luxury-gold shrink-0 mt-0.5" />
            <p className="flex-1 text-sm text-gray-300 leading-relaxed">{error}</p>
            <button onClick={clearError} aria-label="Dismiss" className="text-gray-500 hover:text-white"><X size={16} /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}


const NAV_LINKS = [
  { to: '/shop', label: 'Shop' },
  { to: '/track', label: 'Track order' },
  { to: '/about', label: 'About' },
];

function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { user, isAdmin, logout } = useAuth();
  const { toggleCart, cart } = useCart();
  const { ids: savedIds } = useWishlist();
  const cartItemCount = cart.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const solid = scrolled || location.pathname !== '/' || menuOpen;
  const linkClass = ({ isActive }: { isActive: boolean }) => cn('transition-colors', isActive ? 'text-white' : 'text-gray-400 hover:text-white');

  return (
    <nav className={cn('fixed top-0 left-0 right-0 z-50 transition-all duration-500', solid ? 'h-16 bg-luxury-black/80 backdrop-blur-xl border-b border-white/[0.06]' : 'h-20 bg-transparent')}>
      <div className="max-w-[1400px] mx-auto px-6 md:px-12 h-full flex items-center justify-between">
        <div className="flex items-center gap-12">
          <Link to="/" aria-label="Luxe Doow home" className="text-xl font-display font-bold tracking-[-0.03em]">
            Luxe<span className="text-luxury-gold">doow</span>
          </Link>
          <div className="hidden md:flex items-center gap-8 text-sm">
            {NAV_LINKS.map((l) => <NavLink key={l.to} to={l.to} className={linkClass}>{l.label}</NavLink>)}
            {isAdmin && <NavLink to="/admin" className={({ isActive }) => cn('transition-colors', isActive ? 'text-luxury-gold' : 'text-luxury-gold/70 hover:text-luxury-gold')}>Store admin</NavLink>}
          </div>
        </div>

        <div className="flex items-center gap-5">
          <Link to="/saved" aria-label="Saved items" className="relative text-gray-300 hover:text-white transition-colors">
            <Heart size={18} />
            {savedIds.length > 0 && <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-white/90 text-black text-[9px] flex items-center justify-center font-semibold">{savedIds.length}</span>}
          </Link>
          <button onClick={toggleCart} aria-label="Open bag" className="relative text-gray-300 hover:text-white transition-colors">
            <ShoppingBag size={18} />
            {cartItemCount > 0 && <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-luxury-gold text-black text-[9px] flex items-center justify-center font-semibold">{cartItemCount}</span>}
          </button>
          {user ? (
            <div className="hidden md:flex items-center gap-4">
              <Link to="/profile" className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center overflow-hidden hover:ring-2 hover:ring-luxury-gold/50 transition" aria-label="Your account">
                {user.photoURL ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" /> : <span className="text-xs uppercase">{(user.displayName || user.email || '?').charAt(0)}</span>}
              </Link>
              <button onClick={logout} className="text-gray-500 hover:text-white transition-colors" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
            </div>
          ) : (
            <Link to="/auth" className="hidden md:inline-flex rounded-full border border-white/15 px-4 py-1.5 text-sm text-gray-200 hover:bg-white hover:text-black transition-colors">Sign in</Link>
          )}
          <button onClick={() => setMenuOpen((o) => !o)} className="md:hidden text-gray-200" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="md:hidden absolute top-16 inset-x-0 bg-black/95 backdrop-blur-xl border-b border-white/10 px-6 py-8 space-y-6 text-lg">
            {NAV_LINKS.map((l) => <div key={l.to}><NavLink to={l.to} className={linkClass}>{l.label}</NavLink></div>)}
            <div><NavLink to="/saved" className={linkClass}>Saved items</NavLink></div>
            {user ? (
              <>
                <div><NavLink to="/orders" className={linkClass}>Orders</NavLink></div>
                <div><NavLink to="/profile" className={linkClass}>Account</NavLink></div>
                {isAdmin && <div><NavLink to="/admin" className="text-luxury-gold">Store admin</NavLink></div>}
                <button onClick={logout} className="text-gray-500">Sign out</button>
              </>
            ) : (
              <div><NavLink to="/auth" className={linkClass}>Sign in</NavLink></div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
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

function Footer() {
  return (
    <footer className="py-20 border-t border-white/5 px-6 md:px-12">
      <div className="max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-4 gap-12">
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-xl font-display font-bold tracking-[-0.03em]">Luxe<span className="text-luxury-gold">doow</span></h2>
          <p className="max-w-sm text-gray-500 text-sm leading-relaxed">A small collection of premium pieces, with secure checkout and order tracking.</p>
        </div>
        <div className="space-y-4">
          <h3 className="text-xs uppercase tracking-[0.25em] text-gray-400">Shop</h3>
          <ul className="space-y-3 text-sm text-gray-500">
            <li><Link to="/shop" className="hover:text-white transition-colors">All products</Link></li>
            <li><Link to="/saved" className="hover:text-white transition-colors">Saved items</Link></li>
            <li><Link to="/about" className="hover:text-white transition-colors">About us</Link></li>
          </ul>
        </div>
        <div className="space-y-4">
          <h3 className="text-xs uppercase tracking-[0.25em] text-gray-400">Your account</h3>
          <ul className="space-y-3 text-sm text-gray-500">
            <li><Link to="/orders" className="hover:text-white transition-colors">Orders</Link></li>
            <li><Link to="/track" className="hover:text-white transition-colors">Track an order</Link></li>
            <li><Link to="/profile" className="hover:text-white transition-colors">Profile and address</Link></li>
          </ul>
        </div>
      </div>
      <div className="max-w-[1400px] mx-auto mt-16 pt-8 border-t border-white/5 text-xs text-gray-600">
        © {new Date().getFullYear()} Luxe Doow. All rights reserved.
      </div>
    </footer>
  );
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
              <Navbar />
              <MiniCart />
              <ChatWidget />
              <AuthErrorNotification />
              <main>
                <Suspense fallback={<PageLoader />}>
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
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
              </main>
              <Footer />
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
      <h1 className="text-5xl font-display font-light">Page not found</h1>
      <Link to="/shop" className="rounded-full bg-white text-black px-8 py-3 text-sm font-medium hover:bg-luxury-gold hover:text-white transition-colors">Go to the shop</Link>
    </div>
  );
}
