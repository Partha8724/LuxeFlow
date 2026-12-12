import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { BUSINESS as B } from '../config/business';
import { usePageMeta } from '../hooks/usePageMeta';

export default function Contact() {
  usePageMeta('Contact us', `Questions about a piece or an order? Write to ${B.brand}.`);
  const { user } = useAuth();
  const [form, setForm] = useState({ name: user?.displayName || '', email: user?.email || '', orderId: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      await addDoc(collection(db, 'contact_messages'), {
        name: form.name.trim().slice(0, 100),
        email: form.email.trim().slice(0, 200),
        orderId: form.orderId.trim().slice(0, 64),
        message: form.message.trim().slice(0, 4000),
        uid: user?.uid ?? null,
        status: 'NEW',
        createdAt: serverTimestamp(),
      });
      setState('sent');
    } catch (err) {
      console.error(err);
      setState('error');
    }
  };

  const field = 'w-full bg-white/[0.03] border border-white/15 px-4 py-3 text-sm text-white outline-none focus:border-luxury-gold transition-colors';

  return (
    <div className="pt-36 md:pt-44 pb-32 px-6 md:px-12">
      <div className="max-w-[1200px] mx-auto grid lg:grid-cols-[1fr_1.1fr] gap-16">
        <div>
          <h1 className="font-display font-bold text-5xl md:text-7xl tracking-[-0.04em] leading-[0.95]">Contact us</h1>
          <p className="mt-6 text-lg text-luxury-white/65 leading-relaxed max-w-md">
            Questions about a piece or an order? Write to us here, by email, or {user ? 'through the chat button on any page' : <><Link to="/auth" className="underline underline-offset-4">sign in</Link> and use the chat button</>}. A real person replies within one working day.
          </p>
          <dl className="mt-12 space-y-6 text-sm">
            <div>
              <dt className="text-luxury-white/45">Email</dt>
              <dd className="mt-1"><a href={`mailto:${B.email}`} className="text-luxury-gold underline underline-offset-4">{B.email}</a></dd>
            </div>
            {B.phone && (
              <div>
                <dt className="text-luxury-white/45">Phone</dt>
                <dd className="mt-1">{B.phone}</dd>
              </div>
            )}
            <div>
              <dt className="text-luxury-white/45">Registered address</dt>
              <dd className="mt-1 text-luxury-white/80">{B.legalName}<br />{B.address}{B.gstin && <><br />GSTIN {B.gstin}</>}</dd>
            </div>
            <div>
              <dt className="text-luxury-white/45">Grievance officer</dt>
              <dd className="mt-1 text-luxury-white/80">
                {B.grievanceOfficer.name}<br />
                <a href={`mailto:${B.grievanceOfficer.email}`} className="text-luxury-gold underline underline-offset-4">{B.grievanceOfficer.email}</a>
                {B.grievanceOfficer.phone && <><br />{B.grievanceOfficer.phone}</>}
                <br /><span className="text-luxury-white/45">Complaints acknowledged within 48 hours and resolved within one month.</span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="vitrine p-6 md:p-10 self-start">
          {state === 'sent' ? (
            <div role="status" className="py-16 text-center">
              <h2 className="font-display font-semibold text-3xl">Thank you</h2>
              <p className="mt-3 text-luxury-white/65">We have your message and will reply to {form.email}.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="relative z-10 space-y-5">
              <h2 className="font-display font-semibold text-2xl mb-2">Send a message</h2>
              <div className="grid sm:grid-cols-2 gap-5">
                <label className="block space-y-2 text-sm text-luxury-white/60">Name
                  <input required maxLength={100} className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </label>
                <label className="block space-y-2 text-sm text-luxury-white/60">Email
                  <input required type="email" maxLength={200} className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </label>
              </div>
              <label className="block space-y-2 text-sm text-luxury-white/60">Order number (optional)
                <input maxLength={64} className={field} value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} />
              </label>
              <label className="block space-y-2 text-sm text-luxury-white/60">Message
                <textarea required minLength={5} maxLength={4000} rows={6} className={field} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </label>
              {state === 'error' && <p role="alert" className="text-sm text-red-300">That did not send. Please email us instead.</p>}
              <button disabled={state === 'sending'} className="w-full bg-luxury-white text-luxury-black py-4 text-sm font-semibold hover:bg-luxury-gold transition-colors disabled:opacity-50">
                {state === 'sending' ? 'Sending…' : 'Send message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
