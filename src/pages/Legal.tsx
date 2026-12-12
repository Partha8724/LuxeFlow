import React from 'react';
import { Link } from 'react-router-dom';
import { BUSINESS as B, BUSINESS_INCOMPLETE } from '../config/business';
import { usePageMeta } from '../hooks/usePageMeta';

/*
 * Store policies, written for an Indian online store that takes Razorpay,
 * PayPal and (optionally) cash on delivery. They are a starting template, not
 * legal advice: have them checked before you rely on them.
 */

export function PolicyPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  usePageMeta(title, intro);
  return (
    <div className="pt-36 md:pt-44 pb-32 px-6 md:px-12">
      <div className="max-w-3xl mx-auto">
        {BUSINESS_INCOMPLETE && import.meta.env.DEV && (
          <p className="mb-10 border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">
            Developer note: fill in your business details in <code>src/config/business.ts</code>.
          </p>
        )}
        <h1 className="font-display font-bold text-5xl md:text-7xl tracking-[-0.04em] leading-[0.95]">{title}</h1>
        <p className="mt-6 text-lg text-luxury-white/65 leading-relaxed max-w-2xl">{intro}</p>
        <p className="mt-4 text-sm text-luxury-white/40">Last updated {B.lastUpdated}</p>
        <div className="mt-16 space-y-6 text-luxury-white/70 leading-relaxed [&_h2]:font-display [&_h2]:font-semibold [&_h2]:text-2xl [&_h2]:text-luxury-white [&_h2]:mt-14 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_a]:text-luxury-gold [&_a]:underline [&_a]:underline-offset-4 [&_strong]:text-luxury-white">
          {children}
        </div>
      </div>
    </div>
  );
}

const Email = ({ to = B.email }: { to?: string }) => <a href={`mailto:${to}`}>{to}</a>;

export function ShippingPage() {
  return (
    <PolicyPage title="Shipping and delivery" intro="Delivery is included in the price you pay. Here is when to expect your order and how to follow it.">
      <h2>When it ships</h2>
      <p>Orders leave us or our fulfilment partner within {B.dispatchDays}. Some pieces ship from partner warehouses and may arrive in separate parcels.</p>
      <h2>How long it takes</h2>
      <ul>
        {B.deliveryEstimates.map((d) => <li key={d.region}><strong>{d.region}:</strong> {d.time}</li>)}
      </ul>
      <p>These are estimates. Holidays, weather and courier delays can add time.</p>
      <h2>Following your order</h2>
      <p>Your order's status and courier tracking number appear on <Link to="/orders">your orders page</Link> and the <Link to="/track">order tracking page</Link> as soon as it ships. We email you when it does.</p>
      <h2>Cash on delivery</h2>
      <p>Where cash on delivery is offered, the amount due is shown at checkout and collected by the courier. Please keep the exact amount ready.</p>
      <h2>Lost or damaged parcels</h2>
      <p>If your tracking has not moved for 7 working days, or the parcel arrives damaged, email <Email /> with your order number and photos. We will resend or refund.</p>
    </PolicyPage>
  );
}

export function ReturnsPage() {
  return (
    <PolicyPage title="Returns and refunds" intro={`You can ask to return a piece within ${B.returnWindowDays} days of delivery. Refunds go back to the way you paid.`}>
      <h2>Starting a return</h2>
      <p>Email <Email /> within {B.returnWindowDays} days of delivery with your order number and the item you want to return. We reply within 2 working days with the return address or a pickup.</p>
      <h2>What can be returned</h2>
      <ul>
        <li>Unused items in their original packaging, with tags attached.</li>
        <li>Items that arrived damaged, faulty or different from what you ordered, at no cost to you.</li>
      </ul>
      <p>Personalised items, and items that cannot be resold for hygiene reasons once opened, cannot be returned unless they are faulty.</p>
      <h2>Refunds</h2>
      <ul>
        <li><strong>UPI, cards and net banking (Razorpay):</strong> refunded to the same account, usually within 5 to 7 working days after we receive the item.</li>
        <li><strong>PayPal:</strong> refunded to your PayPal account.</li>
        <li><strong>Cash on delivery:</strong> refunded by bank transfer or UPI to an account you name.</li>
      </ul>
      <p>We email you when the refund is sent.</p>
      <h2>Cancelling an order</h2>
      <p>You can cancel free of charge before your order ships. Email <Email /> with your order number.</p>
    </PolicyPage>
  );
}

export function PrivacyPage() {
  return (
    <PolicyPage title="Privacy" intro="What we collect when you shop with us, why, and how to ask us to change or delete it.">
      <p>This policy follows India's Digital Personal Data Protection Act, 2023. The data fiduciary is {B.legalName}, {B.address}.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> name, email address and photo when you sign in (through Google's Firebase Authentication).</li>
        <li><strong>Your orders:</strong> what you bought, amounts, delivery name, address, PIN code and mobile number.</li>
        <li><strong>Messages:</strong> anything you send us through the chat or the contact form.</li>
        <li><strong>On your device:</strong> your bag and saved items, kept in your browser.</li>
      </ul>
      <p>We never see or store your card, UPI PIN or bank details. Payments are handled by Razorpay and PayPal.</p>
      <h2>Why we use it</h2>
      <p>To take payment, deliver your order, handle returns and refunds, answer your messages, and keep the records tax law requires. If you join our list, to email you about new pieces; every email has a way to stop them.</p>
      <h2>Who we share it with</h2>
      <ul>
        <li><strong>Razorpay and PayPal</strong>, to process payments and refunds.</li>
        <li><strong>Google Firebase</strong>, which stores accounts and orders securely.</li>
        <li><strong>Couriers and fulfilment partners</strong> (including CJ Dropshipping), only the name, address and phone number needed to deliver.</li>
      </ul>
      <p>We do not sell your data.</p>
      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete your data, or withdraw consent, by emailing <Email />. If you are not satisfied with our answer, contact our grievance officer (see <Link to="/contact">Contact</Link>) or the Data Protection Board of India.</p>
      <h2>How long we keep it</h2>
      <p>Order records for 8 years for tax purposes; everything else until you ask us to delete it.</p>
    </PolicyPage>
  );
}

export function TermsPage() {
  return (
    <PolicyPage title="Terms of sale" intro="The agreement between you and us when you buy from this store.">
      <h2>Who you are buying from</h2>
      <p>{B.legalName}, {B.address}.{B.gstin ? ` GSTIN ${B.gstin}.` : ''} Email <Email />{B.phone ? `, phone ${B.phone}` : ''}.</p>
      <h2>Prices and payment</h2>
      <p>Prices in rupees include all taxes. Delivery is included unless checkout shows otherwise. We check every price on our server when you pay. You can pay by UPI, card or net banking through Razorpay, by PayPal for orders in other currencies, and by cash on delivery where offered.</p>
      <h2>Your order</h2>
      <p>Your order is confirmed when payment succeeds (or, for cash on delivery, when we confirm it). If we cannot supply an item we tell you straight away and refund you in full.</p>
      <h2>Delivery, returns and refunds</h2>
      <p>See <Link to="/shipping">Shipping and delivery</Link> and <Link to="/returns">Returns and refunds</Link>.</p>
      <h2>Country of origin</h2>
      <p>{B.countryOfOrigin}.</p>
      <h2>Complaints</h2>
      <p>Email <Email />, or our grievance officer {B.grievanceOfficer.name} at <Email to={B.grievanceOfficer.email} />. We acknowledge complaints within 48 hours and resolve them within one month.</p>
      <h2>Law</h2>
      <p>These terms are governed by the laws of India. Nothing here limits your rights under the Consumer Protection Act, 2019.</p>
    </PolicyPage>
  );
}
