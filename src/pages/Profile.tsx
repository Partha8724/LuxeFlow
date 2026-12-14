import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Package, Heart, MapPin, RefreshCcw, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { usePageMeta } from '../hooks/usePageMeta';

interface ProfileForm {
  name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
}

const EMPTY: ProfileForm = { name: '', phone: '', street: '', city: '', state: '', postcode: '', country: '' };
const input = 'w-full bg-white/[0.03] border border-white/15 px-4 py-3 text-sm outline-none focus:border-luxury-gold transition-colors';

export default function Profile() {
  const { user, logout, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<ProfileForm>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  usePageMeta('Your account');

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }
    getDoc(doc(db, 'profiles', user.uid))
      .then((snap) => {
        const d: any = snap.data() || {};
        setForm({
          name: d.name || user.displayName || '',
          phone: d.phone || '',
          street: d.address?.street || '',
          city: d.address?.city || '',
          state: d.address?.state || '',
          postcode: d.address?.postcode || '',
          country: d.address?.country || '',
        });
      })
      .catch(() => setForm((f) => ({ ...f, name: user.displayName || '' })))
      .finally(() => setLoading(false));
  }, [user, navigate]);

  const set = (key: keyof ProfileForm, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMessage('');
    try {
      await setDoc(
        doc(db, 'profiles', user.uid),
        {
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: user.email || '',
          address: { street: form.street.trim(), city: form.city.trim(), state: form.state.trim(), postcode: form.postcode.trim(), country: form.country.trim() },
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setMessage('Saved. Checkout will fill this in for you.');
    } catch {
      setMessage('Saving failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const sendReset = async () => {
    if (!user?.email) return;
    try {
      await resetPassword(user.email);
      setMessage(`We sent a password reset link to ${user.email}.`);
    } catch {
      setMessage('The reset email could not be sent.');
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen pt-32 pb-24 px-6">
      <div className="max-w-3xl mx-auto space-y-10">
        <div>
          <h1 className="text-4xl font-display font-bold tracking-[-0.03em]">Your account</h1>
          <p className="text-gray-500 mt-2 text-sm">{user.email}</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Link to="/orders" className="border border-white/10 p-5 flex items-center gap-4 hover:border-white/30 transition-colors">
            <Package size={20} className="text-luxury-gold" />
            <div>
              <div className="text-sm">Orders</div>
              <div className="text-xs text-gray-500">See and track what you bought</div>
            </div>
          </Link>
          <Link to="/saved" className="border border-white/10 p-5 flex items-center gap-4 hover:border-white/30 transition-colors">
            <Heart size={20} className="text-luxury-gold" />
            <div>
              <div className="text-sm">Saved items</div>
              <div className="text-xs text-gray-500">Pieces you saved for later</div>
            </div>
          </Link>
        </div>

        <form onSubmit={save} className="border border-white/10 p-6 md:p-8 space-y-5">
          <h2 className="text-lg font-display flex items-center gap-2"><MapPin size={18} className="text-luxury-gold" /> Delivery details</h2>
          {loading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <input className={input} placeholder="Full name" value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
                <input className={input} placeholder="Phone (for the courier)" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" />
              </div>
              <input className={input} placeholder="Street address" value={form.street} onChange={(e) => set('street', e.target.value)} autoComplete="street-address" />
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <input className={input} placeholder="Town or city" value={form.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" />
                <input className={input} placeholder="State or county" value={form.state} onChange={(e) => set('state', e.target.value)} autoComplete="address-level1" />
                <input className={input} placeholder="Postcode" value={form.postcode} onChange={(e) => set('postcode', e.target.value)} autoComplete="postal-code" />
                <input className={input} placeholder="Country" value={form.country} onChange={(e) => set('country', e.target.value)} autoComplete="country-name" />
              </div>
              <button type="submit" disabled={saving} className="bg-luxury-white text-luxury-black px-6 py-2.5 text-sm font-medium hover:bg-luxury-gold hover:text-luxury-black transition-colors disabled:opacity-40 inline-flex items-center gap-2">
                {saving && <RefreshCcw size={14} className="animate-spin" />} Save details
              </button>
            </>
          )}
          {message && <p className="text-sm text-gray-400">{message}</p>}
        </form>

        <div className="flex flex-wrap gap-6 text-sm">
          {user.providerData.some((p) => p.providerId === 'password') && (
            <button onClick={sendReset} className="text-gray-400 hover:text-white underline underline-offset-4">Change password</button>
          )}
          <button onClick={() => logout()} className="text-gray-400 hover:text-white inline-flex items-center gap-2"><LogOut size={14} /> Sign out</button>
        </div>
      </div>
    </div>
  );
}
