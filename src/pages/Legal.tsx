import React from 'react';
import { Link } from 'react-router-dom';
import { BUSINESS as B, BUSINESS_DETAILS_INCOMPLETE } from '../config/business';

/*
 * Starter policy pages. They are written to match how this shop actually works
 * (PayPal checkout, dropshipped fulfilment, Firebase accounts), but they are a
 * template, not legal advice. Have them reviewed for your country before launch.
 */

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  React.useEffect(() => { document.title = `${title} | ${B.brand}`; }, [title]);
  return (
    <div className="pt-40 pb-32 px-6 max-w-3xl mx-auto min-h-screen">
      {BUSINESS_DETAILS_INCOMPLETE && import.meta.env.DEV && (
        <div className="mb-10 p-4 border border-red-500/30 bg-red-500/5 text-xs text-red-300">
          Developer note: fill in your business details in <code>src/config/business.ts</code> before going live.
        </div>
      )}
      <p className="text-[10px] uppercase tracking-[0.5em] text-luxury-gold mb-4">{B.brand}</p>
      <h1 className="text-4xl md:text-5xl font-display font-light mb-4">{title}</h1>
      <p className="text-xs text-gray-600 mb-16">Last updated {B.lastUpdated}</p>
      <div className="space-y-8 text-sm text-gray-400 font-light leading-relaxed [&_h2]:text-white [&_h2]:font-display [&_h2]:text-xl [&_h2]:mt-12 [&_h2]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_a]:text-luxury-gold [&_a]:underline">
        {children}
      </div>
    </div>
  );
}

const Contact = () => <a href={`mailto:${B.email}`}>{B.email}</a>;

export function PrivacyPage() {
  return (
    <Page title="Privacy Policy">
      <p>This policy explains what personal data {B.legalName} ("we") collects when you use {B.siteUrl}, why, and your rights. Questions: <Contact />.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details</strong> – name, email address and profile photo when you sign up or sign in with Google (via Firebase Authentication).</li>
        <li><strong>Order details</strong> – the items you buy, amounts paid, and the delivery address and name you confirm at PayPal.</li>
        <li><strong>Saved profile</strong> – any delivery address you choose to save to your profile.</li>
        <li><strong>Messages</strong> – anything you send through the chat or contact form.</li>
        <li><strong>Device storage</strong> – your basket and recently viewed items are kept in your browser's local storage.</li>
      </ul>
      <p>We never see or store your card or PayPal login details; payments are handled entirely by PayPal.</p>
      <h2>Why we use it</h2>
      <ul>
        <li>To take payment, fulfil and deliver your order, and handle returns (contract).</li>
        <li>To answer your messages and provide customer support (legitimate interest).</li>
        <li>To keep records required by tax and accounting law (legal obligation).</li>
        <li>To suggest products based on items you viewed (legitimate interest). You can clear this at any time by clearing your browser storage.</li>
      </ul>
      <h2>Who we share it with</h2>
      <ul>
        <li><strong>PayPal</strong> – payment processing.</li>
        <li><strong>Google Firebase</strong> – account sign-in and secure data storage.</li>
        <li><strong>Our fulfilment partner (CJ Dropshipping)</strong> – your name, delivery address and order contents, so your parcel can be packed and shipped.</li>
        <li><strong>Couriers</strong> – delivery details needed to deliver your parcel.</li>
        <li><strong>Google Gemini</strong> – product IDs you viewed, to generate recommendations, and the text of chat questions you send to our AI concierge. Please don't include sensitive personal information in chat.</li>
      </ul>
      <p>Some of these providers process data outside the UK/EEA under standard contractual safeguards. We do not sell your data.</p>
      <h2>How long we keep it</h2>
      <p>Order records are kept for 6 years for tax purposes. Account data is kept until you ask us to delete your account. Messages are kept for up to 2 years.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct, delete or export your data, or object to how we use it, by emailing <Contact />. You can also complain to your data protection authority (in the UK, the ICO at ico.org.uk).</p>
      <h2>Cookies and storage</h2>
      <p>We only use storage that is needed for the site to work: staying signed in (Firebase), your basket, and PayPal's checkout. We do not use advertising or analytics cookies. If that changes we'll ask for your consent first.</p>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms of Sale">
      <p>These terms apply to orders placed on {B.siteUrl}, operated by {B.legalName}{B.companyNumber ? ` (company no. ${B.companyNumber})` : ''}, {B.address}.{B.vatNumber ? ` VAT no. ${B.vatNumber}.` : ''} Contact: <Contact />.</p>
      <h2>Orders</h2>
      <p>Your order is a request to buy. A contract is formed once payment is captured and we confirm your order. If an item turns out to be unavailable we will tell you promptly and refund you in full.</p>
      <h2>Prices and payment</h2>
      <p>Prices are shown in the currency displayed and include any applicable VAT unless stated otherwise. Payment is taken through PayPal at checkout. Prices are set by our server at the moment of checkout; if a price shown was clearly an error we may cancel and refund the order.</p>
      <h2>Delivery</h2>
      <p>See our <Link to="/shipping">Shipping Policy</Link>. Risk passes to you when the parcel is delivered to the address you gave. Customers outside the UK/US may have to pay import duties or taxes charged by their country.</p>
      <h2>Your right to cancel</h2>
      <p>If you are a consumer you may cancel within {B.returnWindowDays} days of receiving your goods without giving a reason. See our <Link to="/returns">Returns Policy</Link>.</p>
      <h2>Faulty items</h2>
      <p>Nothing in these terms affects your legal rights. If an item is faulty, not as described or not fit for purpose, contact us and we will repair, replace or refund it in line with consumer law.</p>
      <h2>Liability</h2>
      <p>We are responsible for loss or damage you suffer that is a foreseeable result of us breaking these terms. We are not responsible for losses that were not foreseeable, or for business losses.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the law of England and Wales. If you live elsewhere, you also keep any protections given by the law of your country.</p>
    </Page>
  );
}

export function ReturnsPage() {
  return (
    <Page title="Returns & Refunds">
      <h2>{B.returnWindowDays}-day returns</h2>
      <p>You can return any unused item in its original condition within {B.returnWindowDays} days of delivery. Email <Contact /> with your order number to start a return and we'll send you the return address.</p>
      <h2>Refunds</h2>
      <ul>
        <li>We refund the item price and the standard delivery charge within 14 days of receiving the return (or proof you sent it back).</li>
        <li>Refunds go back to your original payment method through PayPal.</li>
        <li>Unless the item is faulty or wrong, you pay the cost of sending it back.</li>
        <li>We may reduce a refund if an item has been used more than needed to inspect it.</li>
      </ul>
      <h2>Faulty, damaged or wrong items</h2>
      <p>Tell us within 30 days of delivery with a photo of the problem. We'll cover return postage and offer a replacement or full refund.</p>
      <h2>Exceptions</h2>
      <p>Personalised or made-to-order items, and sealed items that can't be returned for health or hygiene reasons once opened, can't be returned unless faulty.</p>
    </Page>
  );
}

export function ShippingPage() {
  return (
    <Page title="Shipping Policy">
      <p>Orders are dispatched within {B.dispatchDays} from our fulfilment partners. You'll get a tracking number once your parcel ships; you can follow it on the <Link to="/track">Tracking</Link> page or in <Link to="/orders">My Orders</Link>.</p>
      <h2>Estimated delivery times</h2>
      <ul>
        {B.deliveryEstimates.map(d => <li key={d.region}><strong>{d.region}:</strong> {d.time}</li>)}
      </ul>
      <p>These are estimates, not guarantees. Customs checks and courier delays can add time.</p>
      <h2>Multiple parcels</h2>
      <p>Items in one order may ship separately from different warehouses.</p>
      <h2>Duties and taxes</h2>
      <p>Orders sent outside the UK or US may incur import duties or taxes charged on arrival, payable by the recipient.</p>
      <h2>Lost parcels</h2>
      <p>If your tracking hasn't updated for 10 working days, or it shows delivered but you haven't received it, email <Contact /> and we'll investigate and resend or refund.</p>
    </Page>
  );
}
