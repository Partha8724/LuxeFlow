import type { Product } from '../types';

/**
 * Single source of truth for the storefront catalog.
 * Imported by the client (Shop, recommendations) AND the server, which uses it
 * to price orders so the browser can never set its own total.
 */
export const CATALOG: Product[] = [
  {
    id: '1',
    name: "Architectural Silk Blazer",
    description: "Hand-stitched mulberry silk from Lake Como. Optimized for early autumn evening events.",
    price: 1250,
    currency: 'GBP',
    images: [
      "https://images.unsplash.com/photo-1594932224010-75f2a778b87d?auto=format&fit=crop&q=80&w=1000",
      "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&q=80&w=1000"
    ],
    category: "Couture",
    status: 'active',
    supplier: 'Direct',
    variants: [
      { sku: 'BLAZER-S', size: 'S', priceModifier: 0 },
      { sku: 'BLAZER-M', size: 'M', priceModifier: 0 }
    ]
  },
  {
    id: '2',
    name: "Onyx Horizon Watch",
    description: "Swiss-movement within a matte volcanic casing. A masterclass in stealth luxury.",
    price: 4800,
    currency: 'GBP',
    images: [
      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&q=80&w=1000",
      "https://images.unsplash.com/photo-1587836141349-eb7ba9872cb0?auto=format&fit=crop&q=80&w=1000"
    ],
    category: "Chronometry",
    status: 'active',
    supplier: 'Direct',
    variants: [
      { sku: 'WATCH-BLACK', color: 'Black', priceModifier: 0 },
    ]
  },
  {
    id: '3',
    name: "Nebula Glass Decanter",
    description: "Hand-blown recycled glass with gold particulate patterns inspired by deep space.",
    price: 340,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1511384012138-3026553dc17d?auto=format&fit=crop&q=80&w=1000"],
    category: "Objects",
    status: 'active',
    supplier: 'Direct'
  },
  {
    id: '4',
    name: "Brutalist Chair",
    description: "Cold-rolled steel and minimalist aesthetic. Designed for sharp architectural spaces.",
    price: 850,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?auto=format&fit=crop&q=80&w=1000"],
    category: "Objects",
    status: 'active',
    supplier: 'Direct'
  },
  {
    id: '5',
    name: "Cashmere Tech Overcoat",
    description: "Water-repellent cashmere blend. Technical elegance for the modern explorer.",
    price: 1850,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1539533727851-6a407ca8a97c?auto=format&fit=crop&q=80&w=1000"],
    category: "Couture",
    status: 'active',
    supplier: 'CJ'
  },
  {
    id: '6',
    name: "Monolith Wireless Speaker",
    description: "Sandstone texture with 360-degree acoustic clarity. Sound as an architectural element.",
    price: 1200,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1589003077984-894e133dabab?auto=format&fit=crop&q=80&w=1000"],
    category: "Electronics",
    status: 'active',
    supplier: 'CJ'
  },
  // Featured in the Discover video feed
  {
    id: 'v1',
    name: "Architectural Timepiece",
    description: "Cold-forged steel with exposed mechanical heartbeat. The zenith of horological engineering.",
    price: 12500,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1587836141349-eb7ba9872cb0?auto=format&fit=crop&q=80&w=1000"],
    category: "Chronometry",
    status: 'active',
    supplier: 'Direct'
  },
  {
    id: 'v2',
    name: "Ceramic Sound Matrix",
    description: "Bespoke acoustic resonance chamber for the true audiophile. Hand-poured porcelain.",
    price: 4200,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1589003077984-894e133dabab?auto=format&fit=crop&q=80&w=1000"],
    category: "Electronics",
    status: 'active',
    supplier: 'Direct'
  },
  {
    id: 'v3',
    name: "Ethereal Silk Drapery",
    description: "Woven from sunlight and spider-silk technology. Zero-weight comfort.",
    price: 890,
    currency: 'GBP',
    images: ["https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&q=80&w=1000"],
    category: "Couture",
    status: 'active',
    supplier: 'Direct'
  }
];

export function findProduct(id: string): Product | undefined {
  return CATALOG.find(p => p.id === id);
}
