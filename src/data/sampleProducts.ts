import type { Product } from '../types';

const img = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=80&w=1200`;

/**
 * Sample pieces. Customers see them (marked as samples, not for sale) only
 * while the shop has no real products yet, so the store never looks empty.
 * In Store admin > Products, "Add the sample products" copies them into the
 * shop as real, buyable products you can then edit or delete.
 */
export const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'sample-onyx-watch',
    name: 'Onyx Horizon Watch',
    tagline: 'Quiet enough for every day, sharp enough for the evening.',
    description: 'A matte black watch with a clean dial and a soft leather strap. Made to be worn daily and noticed rarely.\n\nSample text: replace it with your own product story.',
    price: 12999,
    mrp: 15999,
    currency: 'INR',
    images: [img('1523275335684-37898b6baf30')],
    category: 'Watches',
    status: 'active',
    supplier: 'Direct',
    variants: [
      { id: 'black', name: 'Black strap' },
      { id: 'brown', name: 'Brown strap' },
    ],
    specs: [
      { label: 'Case', value: '40 mm' },
      { label: 'Strap', value: 'Leather, 20 mm' },
      { label: 'In the box', value: 'Watch and travel pouch' },
    ],
  },
  {
    id: 'sample-architectural-timepiece',
    name: 'Architectural Timepiece',
    tagline: 'An open dial that shows how it works.',
    description: 'A skeleton-style watch with a visible movement and a steel case.\n\nSample text: replace it with your own product story.',
    price: 24999,
    currency: 'INR',
    images: [img('1587836141349-eb7ba9872cb0')],
    category: 'Watches',
    status: 'active',
    supplier: 'Direct',
    specs: [
      { label: 'Case', value: '42 mm steel' },
      { label: 'Strap', value: 'Steel bracelet' },
    ],
  },
  {
    id: 'sample-silk-blazer',
    name: 'Architectural Silk Blazer',
    tagline: 'Structured shoulders, soft drape.',
    description: 'A tailored blazer in a silk blend, cut close at the waist.\n\nSample text: replace it with your own product story.',
    price: 8999,
    mrp: 11999,
    currency: 'INR',
    images: [img('1594932224010-75f2a778b87d')],
    category: 'Wardrobe',
    status: 'active',
    supplier: 'Direct',
    variants: [
      { id: 's', name: 'S' },
      { id: 'm', name: 'M' },
      { id: 'l', name: 'L' },
      { id: 'xl', name: 'XL' },
    ],
    specs: [
      { label: 'Fabric', value: 'Silk blend' },
      { label: 'Care', value: 'Dry clean only' },
    ],
  },
  {
    id: 'sample-cashmere-overcoat',
    name: 'Cashmere Overcoat',
    tagline: 'Warm without the weight.',
    description: 'A long overcoat in a cashmere blend with a clean, collarless line.\n\nSample text: replace it with your own product story.',
    price: 14999,
    currency: 'INR',
    images: [img('1539533727851-6a407ca8a97c')],
    category: 'Wardrobe',
    status: 'active',
    supplier: 'Direct',
    variants: [
      { id: 'm', name: 'M' },
      { id: 'l', name: 'L' },
    ],
  },
  {
    id: 'sample-glass-decanter',
    name: 'Nebula Glass Decanter',
    tagline: 'Hand-blown glass for the table.',
    description: 'A heavy-based glass decanter with a stopper, for water or wine.\n\nSample text: replace it with your own product story.',
    price: 3499,
    currency: 'INR',
    images: [img('1511384012138-3026553dc17d')],
    category: 'Home',
    status: 'active',
    supplier: 'Direct',
    specs: [{ label: 'Capacity', value: '1 litre' }],
  },
  {
    id: 'sample-brutalist-chair',
    name: 'Brutalist Lounge Chair',
    tagline: 'A sculpture you can sit in.',
    description: 'A low lounge chair with a solid frame and a deep seat.\n\nSample text: replace it with your own product story.',
    price: 18999,
    currency: 'INR',
    images: [img('1598300042247-d088f8ab3a91')],
    category: 'Home',
    status: 'active',
    supplier: 'Direct',
  },
  {
    id: 'sample-monolith-speaker',
    name: 'Monolith Wireless Speaker',
    tagline: 'Room-filling sound from one quiet block.',
    description: 'A wireless speaker with a fabric front and a single control.\n\nSample text: replace it with your own product story.',
    price: 9999,
    mrp: 12499,
    currency: 'INR',
    images: [img('1589003077984-894e133dabab')],
    category: 'Audio',
    status: 'active',
    supplier: 'Direct',
    specs: [{ label: 'Connection', value: 'Bluetooth' }],
  },
  {
    id: 'sample-silk-scarf',
    name: 'Ethereal Silk Scarf',
    tagline: 'Light enough to forget you are wearing it.',
    description: 'A fine silk scarf with a hand-rolled edge.\n\nSample text: replace it with your own product story.',
    price: 2999,
    currency: 'INR',
    images: [img('1591047139829-d91aecb6caea')],
    category: 'Wardrobe',
    status: 'active',
    supplier: 'Direct',
  },
];

export const isSampleProduct = (id: string) => id.startsWith('sample-');
