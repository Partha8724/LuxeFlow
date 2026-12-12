/**
 * YOUR BUSINESS DETAILS — fill these in before going live.
 * They appear on the Privacy, Terms, Returns, Shipping and Contact pages,
 * and UK/EU law requires a trader's legal name, address and contact email.
 */
export const BUSINESS = {
  brand: 'LuxeFlow',
  legalName: 'LuxeFlow Global (replace with your registered business name)',
  companyNumber: '', // e.g. UK Companies House number, if registered
  vatNumber: '', // only if VAT-registered
  address: 'Replace with your business address',
  email: 'support@example.com', // replace with a real inbox you check
  phone: '',
  siteUrl: 'https://luxe-flow-uyts.vercel.app',
  returnWindowDays: 14,
  dispatchDays: '2–5 working days',
  deliveryEstimates: [
    { region: 'United Kingdom', time: '5–10 working days after dispatch' },
    { region: 'United States', time: '7–12 working days after dispatch' },
    { region: 'Rest of world', time: '10–20 working days after dispatch' },
  ],
  lastUpdated: '12 December 2026',
};

/** True while placeholder details are still in place (shows a warning on legal pages in dev). */
export const BUSINESS_DETAILS_INCOMPLETE =
  BUSINESS.email.endsWith('@example.com') || BUSINESS.address.startsWith('Replace');
