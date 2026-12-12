import React, { useState } from 'react';
import { addDoc, collection, Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { BUSINESS as B } from '../config/business';

export default function Contact() {
  const { user } = useAuth();
  const [form, setForm] = useState({ name: user?.displayName || '', email: user?.email || '', orderId: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  React.useEffect(() => { document.title = `Contact | ${B.brand}`; }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      await addDoc(collection(db, 'contact_messages'), {
        name: form.name.trim().slice(0, 100),
        email: form.email.trim().slice(0, 200),
        orderId: form.orderId.trim().slice(0, 64),
        message: form.message.trim().slice(0, 4000),
        uid: user?.uid || null,
        status: 'NEW',
        createdAt: Timestamp.now(),
      });
      setState('sent');
    } catch (err) {
      console.error(err);
      setState('error');
    }
  };

  const field = 'w-full bg-white/[0.02] border border-white/10 px-4 py-3 text-sm text-white outline-none focus:border-luxury-gold transition-colors';

  return (
    <div className="pt-40 pb-32 px-6 max-w-2xl mx-auto min-h-screen">
      <p className="text-[10px] uppercase tracking-[0.5em] text-luxury-gold mb-4">Customer care</p>
      <h1 className="text-4xl md:text-5xl font-display font-light mb-6">Contact us</h1>
      <p className="text-sm text-gray-400 mb-12">
        Email <a className="text-luxury-gold underline" href={`mailto:${B.email}`}>{B.email}</a>
        {B.phone && <> or call {B.phone}</>}, or send a message below. We reply within 1–2 working days.
      </p>

      {state === 'sent' ? (
        <div className="p-8 border border-luxury-gold/30 text-sm text-gray-300" role="status">
          Thanks — your message has been received. We'll reply to {form.email}.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-5">
            <label className="block space-y-2 text-xs text-gray-500">Name
              <input required maxLength={100} className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="block space-y-2 text-xs text-gray-500">Email
              <input required type="email" maxLength={200} className={field} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            </label>
          </div>
          <label className="block space-y-2 text-xs text-gray-500">Order number (optional)
            <input maxLength={64} className={field} value={form.orderId} onChange={e => setForm({ ...form, orderId: e.target.value })} />
          </label>
          <label className="block space-y-2 text-xs text-gray-500">Message
            <textarea required minLength={5} maxLength={4000} rows={6} className={field} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} />
          </label>
          {state === 'error' && <p role="alert" className="text-xs text-red-400">Sorry, that didn't send. Please email us instead.</p>}
          <button disabled={state === 'sending'} className="w-full py-5 bg-white text-black text-[11px] uppercase tracking-[0.5em] font-black hover:bg-luxury-gold hover:text-white transition-all disabled:opacity-50">
            {state === 'sending' ? 'Sending…' : 'Send message'}
          </button>
        </form>
      )}

      <div className="mt-16 text-xs text-gray-600 space-y-1">
        <p>{B.legalName}</p>
        <p>{B.address}</p>
        {B.companyNumber && <p>Company no. {B.companyNumber}</p>}
      </div>
    </div>
  );
}
