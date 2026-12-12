/**
 * YOUR BUSINESS DETAILS: fill these in before taking real orders.
 * They appear in the footer and on the Shipping, Returns, Privacy, Terms and
 * Contact pages. Indian e-commerce rules (Consumer Protection (E-Commerce)
 * Rules, 2020) require the seller's legal name, address, contact details and a
 * grievance officer to be shown on the site.
 */
export const BUSINESS = {
  brand: 'Luxe Doow',
  legalName: 'Luxe Doow (replace with your registered business name)',
  address: 'Replace with your registered business address, City, State, PIN',
  email: 'support@example.com', // replace with an inbox you check daily
  phone: '', // e.g. +91 98765 43210
  gstin: '', // only if GST-registered
  grievanceOfficer: {
    name: 'Replace with a named person',
    email: 'grievance@example.com',
    phone: '',
  },
  /** Days after delivery that customers can ask to return an item. */
  returnWindowDays: 7,
  dispatchDays: '1–3 working days',
  deliveryEstimates: [
    { region: 'Metro cities', time: '3–5 working days after dispatch' },
    { region: 'Rest of India', time: '5–8 working days after dispatch' },
    { region: 'International (if offered)', time: '10–20 working days after dispatch' },
  ],
  /** Shown on product pages and policies. Update if you import goods. */
  countryOfOrigin: 'Varies by product; shown on each product page where it applies',
  lastUpdated: '12 December 2026',
};

/** True while the placeholder details above are still in place. */
export const BUSINESS_INCOMPLETE = BUSINESS.email.endsWith('@example.com') || BUSINESS.address.startsWith('Replace');
