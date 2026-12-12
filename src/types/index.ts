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
  currency: 'USD' | 'GBP';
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
