import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const LOCALE: Record<string, string> = { GBP: 'en-GB', INR: 'en-IN', USD: 'en-US' };

export function formatCurrency(amount: number, currency: string = 'GBP') {
  return new Intl.NumberFormat(LOCALE[currency] || 'en-US', {
    style: 'currency',
    currency: currency,
    // Rupee prices read better without paise when they are whole numbers.
    minimumFractionDigits: currency === 'INR' && Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Percent off when an MRP above the selling price is set, otherwise 0. */
export function discountPercent(price: number, mrp?: number) {
  if (!mrp || mrp <= price || price <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}
