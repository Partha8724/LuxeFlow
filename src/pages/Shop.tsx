import { motion, AnimatePresence } from 'motion/react';
import { RefreshCcw, ShoppingBag, Eye, Heart, X, ShieldCheck, Truck, Sparkles, TrendingUp, Zap, Anchor, MapPin, AlertCircle, RefreshCw, Wand2, Search } from 'lucide-react';
import { cn, formatCurrency } from '../lib/utils';
import { Product } from '../types';
import { CATALOG } from '../data/catalog';
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TiltCard } from '../components/motion/TiltCard';
import { getRecommendations, AIRecommendation } from '../services/geminiService';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import PayPalPayment from '../components/PayPalPayment';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';

const MOCK_PRODUCTS: Product[] = CATALOG;

interface CheckoutOverlayProps {
  product: Product;
  onClose: () => void;
  onAddToCart: () => void;
}

function CheckoutOverlay({ product, onClose, onAddToCart }: CheckoutOverlayProps) {
  const { user } = useAuth();
  const [success, setSuccess] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [address, setAddress] = useState({
    street: '',
    city: '',
    postcode: '',
    country: ''
  });
  const [loadingProfile, setLoadingProfile] = useState(false);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    
    const fetchAddress = async () => {
      if (user) {
        setLoadingProfile(true);
        try {
          const docRef = doc(db, 'profiles', user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.address) {
              setAddress(data.address);
            }
          }
        } catch (err) {
          console.error(err);
        } finally {
          setLoadingProfile(false);
        }
      }
    };
    fetchAddress();

    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [user]);

  const [paymentError, setPaymentError] = useState<string | null>(null);

  // The server creates and records the order; here we only show the result.
  const handlePaymentSuccess = () => {
    setPaymentError(null);
    setSuccess(true);
  };

  if (success) {
    return (
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-[200] bg-luxury-black flex flex-col items-center justify-center p-12 text-center"
      >
        <div className="w-24 h-24 rounded-full bg-luxury-gold/20 flex items-center justify-center text-luxury-gold mb-8">
           <ShieldCheck size={48} />
        </div>
        <h2 className="text-4xl font-display font-light mb-4">Procurement Authorized</h2>
        <p className="text-gray-500 text-xs uppercase tracking-[0.4em] mb-12">Payment confirmed. You can follow this order from your Orders page.</p>
        <button 
          onClick={onClose}
          className="px-12 py-5 border border-white/20 text-white text-[10px] uppercase tracking-[0.4em] hover:bg-white hover:text-black transition-all"
        >
          Return to Archive
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-luxury-black flex flex-col md:flex-row overflow-y-auto overflow-x-hidden"
    >
      <button 
        onClick={onClose} 
        className="fixed top-8 right-8 z-[110] w-12 h-12 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/20 text-white backdrop-blur-md transition-all group border border-white/10"
      >
        <X size={20} className="group-hover:rotate-90 transition-transform duration-500" />
      </button>

      <div className="w-full md:w-[55%] relative min-h-[50vh] md:min-h-screen bg-[#020202] flex items-center justify-center p-12 md:sticky md:top-0">
          <div className="absolute inset-0 bg-gradient-to-tr from-luxury-black/90 via-transparent to-transparent z-10" />
          <motion.img 
            initial={{ scale: 1.1, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 1.2 }}
            src={product.images[0]} 
            className="relative z-10 w-full max-w-2xl aspect-square object-contain drop-shadow-[0_0_80px_rgba(255,255,255,0.05)]"
          />
      </div>

      <div className="w-full md:w-[45%] p-8 md:p-16 lg:p-24 flex flex-col justify-center bg-luxury-black">
         <motion.div 
           initial={{ y: 20, opacity: 0 }}
           animate={{ y: 0, opacity: 1 }}
           transition={{ delay: 0.3 }}
           className="max-w-xl self-center"
         >
            <div className="text-[10px] uppercase tracking-[0.5em] text-luxury-gold mb-8 flex items-center gap-3">
              <span className="w-8 h-px bg-luxury-gold"></span>
              Procurement Reserve
            </div>
            <h2 className="text-4xl md:text-6xl font-display font-light text-white mb-6 leading-tight">
              {product.name}
            </h2>
            <div className="text-3xl font-mono text-white/90 mb-12">
              {formatCurrency(product.price, product.currency)}
            </div>
            <p className="text-gray-400 font-light leading-relaxed mb-16 text-sm text-justify">
              {product.description}
            </p>
            
            <div className="space-y-6">
              <div className="flex justify-between items-center bg-white/[0.02] border border-white/5 p-5">
                <span className="text-[10px] uppercase tracking-widest text-gray-500">Logistics</span>
                <span className="text-xs font-mono text-white flex items-center gap-2">
                   <Truck size={14} className="text-luxury-gold" /> Global Express
                </span>
              </div>

              {user ? (
                <div className="space-y-10">
                  <div className="p-8 border border-luxury-gold/30 bg-luxury-gold/5 flex items-center justify-between group">
                     <div className="flex items-center gap-5">
                        <div className="w-12 h-12 rounded-full bg-luxury-gold/20 flex items-center justify-center text-luxury-gold">
                           <MapPin size={24} />
                        </div>
                        <div>
                          <h4 className="text-[11px] uppercase tracking-[0.4em] text-white font-black">Fulfillment Destination</h4>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 mt-1 font-medium">
                            {address.street ? `${address.street}, ${address.city}` : 'No global node identified'}
                          </p>
                        </div>
                     </div>
                     <button 
                       onClick={() => setShowAddress(!showAddress)}
                       className="text-[10px] uppercase tracking-widest text-luxury-gold font-bold hover:text-white transition-colors"
                     >
                       {showAddress ? 'Lock Entry' : 'Override'}
                     </button>
                  </div>

                  <AnimatePresence>
                    {showAddress && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden space-y-6 pt-2"
                      >
                         <div className="grid grid-cols-2 gap-6">
                            <input 
                              id="checkout-street"
                              type="text" 
                              placeholder="STREET ADDRESS"
                              value={address.street}
                              onChange={(e) => setAddress({...address, street: e.target.value})}
                              className="col-span-2 bg-white/[0.02] border border-white/10 p-5 text-[10px] uppercase tracking-widest outline-none focus:border-luxury-gold transition-all text-white font-bold"
                            />
                            <input 
                              id="checkout-city"
                              type="text" 
                              placeholder="CITY"
                              value={address.city}
                              onChange={(e) => setAddress({...address, city: e.target.value})}
                              className="bg-white/[0.02] border border-white/10 p-5 text-[10px] uppercase tracking-widest outline-none focus:border-luxury-gold transition-all text-white font-bold"
                            />
                            <input 
                              id="checkout-postcode"
                              type="text" 
                              placeholder="POSTCODE"
                              value={address.postcode}
                              onChange={(e) => setAddress({...address, postcode: e.target.value})}
                              className="bg-white/[0.02] border border-white/10 p-5 text-[10px] uppercase tracking-widest outline-none focus:border-luxury-gold font-mono text-white font-bold"
                            />
                            <input 
                              id="checkout-country"
                              type="text" 
                              placeholder="COUNTRY"
                              value={address.country}
                              onChange={(e) => setAddress({...address, country: e.target.value})}
                              className="col-span-2 bg-white/[0.02] border border-white/10 p-5 text-[10px] uppercase tracking-widest outline-none focus:border-luxury-gold transition-all text-white font-bold"
                            />
                         </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="pt-4 space-y-8">
                    <div className="p-6 border border-white/10 bg-white/[0.01] flex items-center gap-5">
                       <ShieldCheck size={24} className="text-luxury-gold" />
                       <div className="text-[11px] uppercase tracking-[0.4em] text-gray-400 font-black">Secure checkout with PayPal</div>
                    </div>

                    <div className="p-6 border border-white/10 bg-white/[0.01] flex items-center gap-4">
                       <Truck size={18} className="text-luxury-gold" />
                       <p className="text-[9px] uppercase tracking-[0.4em] text-gray-400 font-black">
                          Tracked delivery · 14-day returns · <Link to="/shipping" className="underline hover:text-white">Details</Link>
                       </p>
                    </div>

                    {(!address.street || !address.city || !address.country) ? (
                      <div className="p-12 border border-red-500/10 bg-red-500/5 text-center space-y-6">
                        <AlertCircle size={32} className="mx-auto text-red-500/30" />
                        <p className="text-[11px] uppercase tracking-[0.5em] text-red-400 font-bold leading-relaxed">
                          Fulfillment coordinates missing.
                        </p>
                        <button 
                          onClick={() => setShowAddress(true)}
                          className="px-8 py-3 bg-white/5 border border-white/10 text-[10px] uppercase tracking-widest text-white hover:bg-white hover:text-black transition-all font-bold"
                        >
                          Manual Input Mode
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {!user ? (
                          <Link to="/auth" className="block w-full text-center py-6 bg-white text-black text-[11px] uppercase tracking-[0.5em] font-black hover:bg-luxury-gold hover:text-white transition-all">
                            Sign in to purchase
                          </Link>
                        ) : (
                          <PayPalPayment
                            items={[{ productId: product.id, quantity: 1 }]}
                            shippingInfo={{ name: user.displayName || '', address: address.street, city: address.city, postcode: address.postcode, country: address.country }}
                            onSuccess={handlePaymentSuccess}
                            onError={setPaymentError}
                          />
                        )}
                        {paymentError && (
                          <p role="alert" className="text-[11px] text-red-400 text-center">{paymentError}</p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-6 mt-12">
                      <button 
                        id="checkout-add-to-cart"
                        onClick={() => { onAddToCart(); onClose(); }}
                        className="flex-1 py-8 bg-black/40 border border-white/10 text-white text-[11px] uppercase tracking-[0.6em] font-extrabold hover:bg-white hover:text-black transition-all shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
                      >
                        Add to Reserve Collection
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-10">
                  <div className="p-12 border border-white/5 bg-white/5 text-center relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-100 transition-opacity">
                      <ShieldCheck size={48} className="text-luxury-gold" />
                    </div>
                    <p className="text-[11px] uppercase tracking-[0.5em] text-gray-400 mb-10 leading-relaxed font-bold">
                      Identity verification protocol required for architectural procurement.
                    </p>
                    <Link 
                      id="checkout-auth-link"
                      to="/auth" 
                      className="inline-block px-16 py-6 bg-white text-black text-[11px] uppercase tracking-[0.5em] font-extrabold hover:bg-luxury-gold hover:text-white transition-all duration-700 shadow-2xl"
                    >
                      Authenticate Now
                    </Link>
                  </div>
                </div>
              )}
            </div>
         </motion.div>
      </div>
    </motion.div>
  );
}

const ProductCard: React.FC<{ product: Product; index: number; onSelect: () => void }> = ({ product, onSelect }) => {
  const { addToCart } = useCart();
  return (
    <article className="group">
      <TiltCard max={7}>
        <button
          type="button"
          onClick={onSelect}
          aria-label={`View ${product.name}`}
          className="vitrine block w-full aspect-[4/5] overflow-hidden text-left"
        >
          <img
            src={product.images[0]}
            alt={product.name}
            loading="lazy"
            className="absolute inset-[8%] w-[84%] h-[84%] object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            style={{ boxShadow: '0 30px 40px -24px rgb(0 0 0 / 0.9)', transform: 'translateZ(30px)' }}
          />
          <span className="absolute top-4 left-4 text-xs text-luxury-white/70 bg-luxury-black/60 backdrop-blur px-2.5 py-1">
            {product.category}
          </span>
        </button>
      </TiltCard>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-lg text-luxury-white leading-snug">
            <button type="button" onClick={onSelect} className="text-left hover:text-luxury-gold transition-colors">{product.name}</button>
          </h3>
          <p className="text-sm text-luxury-white/50 mt-1 line-clamp-1">{product.description}</p>
        </div>
        <span className="font-display text-luxury-white tabular-nums whitespace-nowrap">{formatCurrency(product.price, product.currency)}</span>
      </div>
      <button
        type="button"
        onClick={() => addToCart(product)}
        className="mt-4 w-full py-3 border border-luxury-white/15 text-sm text-luxury-white hover:bg-luxury-white hover:text-luxury-black transition-colors flex items-center justify-center gap-2"
      >
        <ShoppingBag size={15} /> Add to basket
      </button>
    </article>
  );
}

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [selectedProduct, setSelectedProductState] = useState<Product | null>(
    () => MOCK_PRODUCTS.find(p => p.id === params.get('item')) ?? null
  );
  const [filterCategory, setFilterCategory] = useState<string>(() => params.get('category') || 'All');

  // Keep the open product in the URL so it can be shared and the back button closes it.
  const setSelectedProduct = (p: Product | null) => {
    setSelectedProductState(p);
    const next = new URLSearchParams(params);
    if (p) next.set('item', p.id); else next.delete('item');
    setParams(next, { replace: !p });
    if (p) {
      try {
        const viewed: string[] = JSON.parse(localStorage.getItem('luxe_viewed_products') || '[]');
        localStorage.setItem('luxe_viewed_products', JSON.stringify([...viewed.filter(id => id !== p.id), p.id].slice(-10)));
      } catch { /* ignore */ }
    }
  };

  useEffect(() => {
    const id = params.get('item');
    setSelectedProductState(id ? MOCK_PRODUCTS.find(p => p.id === id) ?? null : null);
  }, [params]);
  const [searchTerm, setSearchTerm] = useState('');
  const [aiSearchQuery, setAiSearchQuery] = useState('');
  const [isAiSearchOpen, setIsAiSearchOpen] = useState(false);
  const [aiSearchLoading, setAiSearchLoading] = useState(false);

  const handleAiSearch = async () => {
    if (!aiSearchQuery) return;
    setAiSearchLoading(true);
    setTimeout(() => {
      setSearchTerm(aiSearchQuery);
      setIsAiSearchOpen(false);
      setAiSearchLoading(false);
    }, 1500);
  };
  const { addToCart } = useCart();
  const [recs, setRecs] = useState<AIRecommendation | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);

  useEffect(() => {
    async function loadRecs() {
      const stored = localStorage.getItem('luxe_viewed_products');
      const viewed = stored ? JSON.parse(stored) : [];
      
      if (Array.isArray(viewed) && viewed.length > 0) {
        setLoadingRecs(true);
        const data = await getRecommendations(viewed.slice(-3), MOCK_PRODUCTS);
        setRecs(data);
        setLoadingRecs(false);
      }
    }
    loadRecs();
  }, []);

  const filtered = useMemo(() => {
    return MOCK_PRODUCTS.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = filterCategory === 'All' || p.category === filterCategory;
      return matchesSearch && matchesCat;
    });
  }, [searchTerm, filterCategory]);

  const categories = ['All', ...new Set(MOCK_PRODUCTS.map(p => p.category))];

  return (
    <div className="pt-32 md:pt-40 px-6 md:px-12 pb-32 max-w-[1400px] mx-auto min-h-screen">
      <AnimatePresence>
        {isAiSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-full max-w-4xl"
            >
              <div className="text-luxury-gold text-[10px] uppercase tracking-[0.5em] mb-4 font-black flex items-center gap-4">
                <Wand2 size={16} /> Semantic Search Architect
              </div>
              <div className="relative">
                <input 
                  autoFocus
                  type="text"
                  placeholder="Describe your vision (e.g. 'Minimalist techware for a Tokyo winter')..."
                  value={aiSearchQuery}
                  onChange={(e) => setAiSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAiSearch()}
                  className="w-full bg-transparent border-b-2 border-white/10 p-8 text-3xl md:text-5xl font-display font-light text-white focus:outline-none focus:border-luxury-gold transition-colors placeholder:text-gray-800"
                />
                {aiSearchLoading && (
                  <div className="absolute right-0 bottom-4">
                     <motion.div 
                       animate={{ rotate: 360 }}
                       transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                       className="w-12 h-12 border-2 border-luxury-gold/20 border-t-luxury-gold rounded-full"
                     />
                  </div>
                )}
              </div>
              <div className="mt-12 flex justify-between items-center">
                <div className="flex gap-6 text-[10px] uppercase tracking-widest text-gray-500 font-bold">
                  <span>Press Enter to Architect</span>
                  <span className="text-luxury-gold/30">|</span>
                  <span className="hover:text-white cursor-pointer" onClick={() => setIsAiSearchOpen(false)}>Escape to Exit</span>
                </div>
                <button 
                  onClick={handleAiSearch}
                  className="bg-white text-black px-12 py-5 text-[10px] uppercase tracking-widest font-black hover:bg-luxury-gold hover:text-white transition-all shadow-2xl"
                >
                  Process Vision
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="mb-16 md:mb-20 flex flex-col lg:flex-row lg:items-end justify-between gap-10 border-b border-luxury-white/10 pb-10">
        <div>
          <h1 className="font-display font-bold text-5xl md:text-7xl text-luxury-white tracking-[-0.04em]">The collection</h1>
          <p className="mt-3 text-luxury-white/60">{filtered.length} {filtered.length === 1 ? 'piece' : 'pieces'}{filterCategory !== 'All' ? ` in ${filterCategory}` : ''}</p>
        </div>

        <div className="flex flex-col gap-5 w-full lg:w-auto">
          <div role="tablist" aria-label="Filter by kind" className="flex gap-2 overflow-x-auto no-scrollbar">
            {categories.map(cat => (
              <button
                key={cat}
                role="tab"
                aria-selected={filterCategory === cat}
                onClick={() => setFilterCategory(cat)}
                className={cn(
                  "px-4 py-2 text-sm whitespace-nowrap border transition-colors",
                  filterCategory === cat
                    ? "bg-luxury-white text-luxury-black border-luxury-white"
                    : "border-luxury-white/15 text-luxury-white/70 hover:text-luxury-white hover:border-luxury-white/40"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <label className="relative block lg:w-96">
            <span className="sr-only">Search the collection</span>
            <input
              type="search"
              placeholder="Search by name"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-luxury-white/[0.04] border border-luxury-white/15 py-3 pl-11 pr-4 text-sm text-luxury-white outline-none focus:border-luxury-gold transition-colors placeholder:text-luxury-white/40"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-luxury-white/40" size={16} />
          </label>
        </div>
      </div>

      {recs && recs.productIds && Array.isArray(recs.productIds) && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mb-32 p-12 glass border-luxury-gold/20 relative group overflow-hidden"
        >
          <div className="absolute top-0 right-0 p-8">
            <Zap className="text-luxury-gold/20" size={64} />
          </div>
          <div className="relative z-10 max-w-2xl mb-16">
            <div className="text-[10px] uppercase tracking-[0.3em] text-luxury-gold mb-4 font-bold">Picked for you</div>
            <h2 className="text-3xl font-display font-light mb-6">Based on what you viewed</h2>
            <p className="text-sm text-gray-400 font-light italic leading-relaxed">"{recs.reasoning}"</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
             {MOCK_PRODUCTS.filter(p => recs.productIds.includes(p.id)).map((p, i) => (
                <ProductCard key={`rec-${p.id}`} product={p} index={i} onSelect={() => setSelectedProduct(p)} />
             ))}
          </div>
        </motion.div>
      )}

      {/* Grid */}
      {filtered.length === 0 && (
        <div className="py-24 text-center">
          <p className="text-luxury-white/70">Nothing matches "{searchTerm}".</p>
          <button onClick={() => { setSearchTerm(''); setFilterCategory('All'); }} className="mt-4 text-luxury-gold underline underline-offset-4">Clear search and filters</button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16 md:gap-y-20">
        {filtered.map((product, idx) => (
          <ProductCard 
            key={product.id} 
            product={product} 
            index={idx} 
            onSelect={() => setSelectedProduct(product)} 
          />
        ))}
      </div>

      <AnimatePresence>
        {selectedProduct && (
          <CheckoutOverlay 
            product={selectedProduct} 
            onClose={() => setSelectedProduct(null)}
            onAddToCart={() => {
              addToCart(selectedProduct);
              setSelectedProduct(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
