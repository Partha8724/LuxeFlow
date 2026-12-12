export interface ProductVariant {
  sku: string;
  size?: string;
  color?: string;
  priceModifier?: number;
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
  createdAt?: { seconds: number };
}

export interface ShippingAddress {
  name: string;
  street: string;
  city: string;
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
