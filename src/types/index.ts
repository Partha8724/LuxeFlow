/** One option of a product (a size, colour or finish). */
export interface ProductVariant {
  id: string;
  /** What the customer picks, e.g. "Black, 40 mm". */
  name: string;
  /** Overrides the product price when set. */
  price?: number;
  /** CJ variant ID (vid) used to place this option's order with CJ. */
  externalId?: string;
  /** Optional stock for this option only. */
  stock?: number;
}

/** A close-up shown on the product page: a photo with a short caption. */
export interface ProductDetailBlock {
  image: string;
  title: string;
  text: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  /** Original price (MRP), shown struck through when higher than price. */
  mrp?: number;
  currency: 'USD' | 'GBP' | 'INR';
  images: string[];
  category: string;
  status: 'active' | 'out_of_stock' | 'draft';
  supplier: 'CJ' | 'Spocket' | 'Direct';
  supplierId?: string;
  externalId?: string;
  stock?: number;
  variants?: ProductVariant[];
  /** One line under the name on the product page. */
  tagline?: string;
  /**
   * Turn-on-scroll photos, in order, all the same size: a full turn of the
   * product. 24 or more give a smooth turn; fewer than 8 are ignored.
   */
  frames?: string[];
  details?: ProductDetailBlock[];
  specs?: ProductSpec[];
  /** A built-in sample shown while the shop is empty; it cannot be bought. */
  sample?: boolean;
  createdAt?: { seconds: number };
}

export interface ShippingAddress {
  name: string;
  street: string;
  city: string;
  /** State or province; couriers need it. */
  state?: string;
  postcode: string;
  country: string;
  phone?: string;
}

export interface UserProfile {
  uid: string;
  role: 'ADMIN' | 'SELLER' | 'BUYER';
  email: string;
  region: 'UK' | 'USA' | 'GLOBAL';
}
