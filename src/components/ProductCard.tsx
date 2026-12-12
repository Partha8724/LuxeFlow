import React from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { Heart, Plus } from 'lucide-react';
import { Product } from '../types';
import { cn, formatCurrency, discountPercent } from '../lib/utils';
import { useCart } from '../contexts/CartContext';
import { useWishlist } from '../contexts/WishlistContext';
import { TiltCard } from './motion/TiltCard';

export default function ProductCard({ product, index = 0 }: { product: Product; index?: number; key?: string }) {
  const { addToCart } = useCart();
  const wishlist = useWishlist();
  const saved = wishlist.has(product.id);
  const soldOut = product.status === 'out_of_stock';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: Math.min(index, 6) * 0.06, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="group"
    >
      <TiltCard max={7}>
      <div className="vitrine relative aspect-[4/5] overflow-hidden">
        <Link to={`/product/${product.id}`} aria-label={product.name}>
          {product.images[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              loading="lazy"
              className={cn('absolute inset-[7%] w-[86%] h-[86%] object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.03]', soldOut && 'opacity-50')}
              style={{ boxShadow: '0 30px 40px -24px rgb(0 0 0 / 0.9)' }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">No image</div>
          )}
        </Link>

        <span className="absolute top-4 left-4 z-10 text-xs bg-luxury-black/70 backdrop-blur px-2.5 py-1 text-luxury-white/80">
          {soldOut ? 'Sold out' : product.sample ? `Sample · ${product.category}` : product.category}
        </span>

        <button
          onClick={() => wishlist.toggle(product.id)}
          aria-label={saved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-luxury-black/60 backdrop-blur flex items-center justify-center hover:bg-black/70 transition-colors"
        >
          <Heart size={16} className={saved ? 'fill-luxury-gold text-luxury-gold' : 'text-white'} />
        </button>

        {!soldOut && !product.sample && (
          <button
            onClick={() => addToCart(product)}
            className="absolute bottom-4 right-4 z-10 flex items-center gap-2 rounded-full bg-luxury-white text-luxury-black pl-4 pr-5 py-2.5 text-xs font-medium opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 focus:opacity-100 focus:translate-y-0 transition-all duration-300 shadow-lg"
          >
            <Plus size={14} /> Add to bag
          </button>
        )}
      </div>
      </TiltCard>

      <Link to={`/product/${product.id}`} className="block mt-5 space-y-1">
        <div className="flex justify-between items-baseline gap-4">
          <h3 className="text-lg font-display font-semibold group-hover:text-luxury-gold transition-colors">{product.name}</h3>
          <span className="text-sm text-white/80 whitespace-nowrap text-right">
            {formatCurrency(product.price, product.currency)}
            {discountPercent(product.price, product.mrp) > 0 && (
              <span className="block text-xs text-gray-500">
                <s>{formatCurrency(product.mrp!, product.currency)}</s> <span className="text-luxury-gold">{discountPercent(product.price, product.mrp)}% off</span>
              </span>
            )}
          </span>
        </div>
        <p className="text-sm text-gray-500 line-clamp-1">{product.description}</p>
      </Link>
    </motion.div>
  );
}
