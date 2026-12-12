import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ShoppingBag, Menu, X, Heart, Search, User as UserIcon, LogOut, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { useProducts } from '../../hooks/useProducts';
import { cn, formatCurrency } from '../../lib/utils';

/** Only promises the store actually keeps. */
const ANNOUNCEMENTS = [
  'Delivery included on every order',
  'Pay by UPI, card or net banking',
  'Follow every order from your account',
];

const NAV_LINKS = [
  { to: '/shop', label: 'Shop' },
  { to: '/track', label: 'Track order' },
  { to: '/about', label: 'About' },
];

export const Wordmark: React.FC<{ className?: string; accent?: boolean }> = ({ className, accent = true }) => (
  <span className={cn('font-display font-bold tracking-[-0.04em]', className)}>
    Luxe<span className={accent ? 'text-luxury-gold' : undefined}>doow</span>
  </span>
);

function AnnouncementBar({ hidden }: { hidden: boolean }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % ANNOUNCEMENTS.length), 4500);
    return () => clearInterval(t);
  }, [reduce]);
  return (
    <motion.div
      initial={false}
      animate={{ height: hidden ? 0 : 32 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="overflow-hidden bg-luxury-gold text-luxury-black"
      aria-live="polite"
    >
      <div className="h-8 flex items-center justify-center text-xs font-semibold">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35 }}>
            {ANNOUNCEMENTS[i]}
          </motion.span>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/** Full-screen product search. Opens from the search icon, "/" or Ctrl/Cmd + K. */
function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { products } = useProducts();
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQ('');
    const t = setTimeout(() => input.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  const term = q.trim().toLowerCase();
  const results = useMemo(
    () => (term ? products.filter((p) => `${p.name} ${p.category} ${p.tagline ?? ''}`.toLowerCase().includes(term)) : products).slice(0, 6),
    [products, term],
  );
  const categories = useMemo(() => Array.from(new Set<string>(products.map((p) => p.category))).slice(0, 6), [products]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onClose();
    navigate(term ? `/shop?q=${encodeURIComponent(q.trim())}` : '/shop');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[200] bg-luxury-black/95 backdrop-blur-xl overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Search the store"
        >
          <div className="max-w-[1200px] mx-auto px-6 md:px-12 pt-8 pb-20">
            <div className="flex justify-between items-center mb-12">
              <Wordmark className="text-2xl" />
              <button onClick={onClose} aria-label="Close search" className="p-2 text-luxury-white/70 hover:text-white"><X size={22} /></button>
            </div>
            <form onSubmit={submit} className="flex items-center gap-4 border-b border-white/20 focus-within:border-luxury-gold pb-4 transition-colors">
              <Search size={26} className="text-luxury-white/40 shrink-0" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search the collection"
                aria-label="Search the collection"
                className="flex-1 bg-transparent font-display font-semibold text-3xl md:text-5xl tracking-[-0.03em] outline-none placeholder:text-luxury-white/25"
              />
            </form>
            {!term && categories.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2">
                {categories.map((c) => (
                  <Link key={c} to={`/shop?category=${encodeURIComponent(c)}`} onClick={onClose} className="border border-white/15 px-4 py-2 text-sm text-luxury-white/75 hover:border-luxury-gold hover:text-white transition-colors">{c}</Link>
                ))}
              </div>
            )}
            <p className="mt-12 mb-6 text-sm text-luxury-white/45">{term ? `${results.length ? 'Top matches' : 'Nothing matches that yet'}` : 'Popular now'}</p>
            <ul className="grid grid-cols-2 md:grid-cols-3 gap-6">
              {results.map((p) => (
                <li key={p.id}>
                  <Link to={`/product/${p.id}`} onClick={onClose} className="group block">
                    <div className="vitrine aspect-[4/5] overflow-hidden">
                      {p.images[0] && <img src={p.images[0]} alt="" className="absolute inset-[8%] w-[84%] h-[84%] object-cover group-hover:scale-[1.03] transition-transform duration-500" />}
                    </div>
                    <div className="mt-3 flex justify-between gap-3 text-sm">
                      <span className="text-white group-hover:text-luxury-gold transition-colors">{p.name}</span>
                      <span className="text-luxury-white/60 whitespace-nowrap">{formatCurrency(p.price, p.currency)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {term && (
              <button onClick={submit as any} className="mt-10 inline-flex items-center gap-2 text-luxury-gold hover:text-white">
                See every result for "{q.trim()}" <ArrowRight size={16} />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const { user, isAdmin, logout } = useAuth();
  const { toggleCart, cart } = useCart();
  const { ids: savedIds } = useWishlist();
  const count = cart.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // "/" or Ctrl/Cmd + K opens search, as on most large stores.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  const solid = scrolled || location.pathname !== '/' || menuOpen;
  const link = ({ isActive }: { isActive: boolean }) => cn('relative py-1 transition-colors', isActive ? 'text-white after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-luxury-gold' : 'text-luxury-white/60 hover:text-white');
  const icon = 'relative p-2 text-luxury-white/75 hover:text-white transition-colors';

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-50">
        <AnnouncementBar hidden={scrolled} />
        <nav className={cn('transition-colors duration-500', solid ? 'bg-luxury-black/85 backdrop-blur-xl border-b border-white/[0.07]' : 'bg-transparent border-b border-transparent')}>
          <div className="max-w-[1400px] mx-auto px-4 md:px-12 h-16 grid grid-cols-[1fr_auto_1fr] items-center">
            <div className="flex items-center gap-8 text-sm">
              <button onClick={() => setMenuOpen((o) => !o)} className="md:hidden p-2 -ml-2 text-luxury-white/80" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <div className="hidden md:flex items-center gap-8">
                {NAV_LINKS.map((l) => <NavLink key={l.to} to={l.to} className={link}>{l.label}</NavLink>)}
                {isAdmin && <NavLink to="/admin" className={({ isActive }) => cn('transition-colors', isActive ? 'text-luxury-gold' : 'text-luxury-gold/75 hover:text-luxury-gold')}>Store admin</NavLink>}
              </div>
            </div>

            <Link to="/" aria-label="Luxe Doow home" className="justify-self-center"><Wordmark className="text-2xl md:text-[1.7rem]" /></Link>

            <div className="flex items-center justify-end gap-1 md:gap-2">
              <button onClick={() => setSearchOpen(true)} aria-label="Search" className={icon}><Search size={18} /></button>
              <Link to="/saved" aria-label={`Saved items (${savedIds.length})`} className={cn(icon, 'hidden sm:block')}>
                <Heart size={18} />
                {savedIds.length > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-luxury-white text-luxury-black text-[9px] flex items-center justify-center font-semibold">{savedIds.length}</span>}
              </Link>
              <Link to={user ? '/profile' : '/auth'} aria-label={user ? 'Your account' : 'Sign in'} className={cn(icon, 'hidden md:block')}>
                {user?.photoURL ? <img src={user.photoURL} alt="" className="w-[18px] h-[18px] rounded-full object-cover" /> : <UserIcon size={18} />}
              </Link>
              <button onClick={toggleCart} aria-label={`Open bag (${count} items)`} className={icon}>
                <ShoppingBag size={18} />
                {count > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-luxury-gold text-luxury-black text-[9px] flex items-center justify-center font-semibold">{count}</span>}
              </button>
            </div>
          </div>
        </nav>
      </header>

      {/* Full-screen menu on phones */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 z-40 bg-luxury-black pt-32 px-6 pb-10 flex flex-col"
          >
            <nav className="flex flex-col gap-2" aria-label="Main">
              {[...NAV_LINKS, { to: '/saved', label: 'Saved' }, ...(user ? [{ to: '/orders', label: 'Orders' }, { to: '/profile', label: 'Account' }] : [{ to: '/auth', label: 'Sign in' }]), ...(isAdmin ? [{ to: '/admin', label: 'Store admin' }] : [])].map((l, i) => (
                <motion.div key={l.to} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i, duration: 0.4 }}>
                  <NavLink to={l.to} className={({ isActive }) => cn('block font-display font-bold text-4xl tracking-[-0.03em] py-2', isActive ? 'text-luxury-gold' : 'text-luxury-white')}>{l.label}</NavLink>
                </motion.div>
              ))}
            </nav>
            <div className="mt-auto space-y-3 text-sm text-luxury-white/55">
              <Link to="/contact" className="block">Contact us</Link>
              <Link to="/shipping" className="block">Shipping and delivery</Link>
              <Link to="/returns" className="block">Returns and refunds</Link>
              {user && <button onClick={logout} className="flex items-center gap-2 pt-3"><LogOut size={14} /> Sign out</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
