import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, RefreshCcw } from 'lucide-react';
import { api, apiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass, inputClass } from './shared';

interface Check {
  id: string;
  label: string;
  ok: boolean;
  /** True when the check can't be judged yet, like order emails before the first order. */
  pending?: boolean;
  note: string;
}

const OPTIONAL = ['cj', 'ai', 'cod', 'paypal'];

/** Shows which services the live store has switched on, checked on the server. */
export default function Status() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [checkedAt, setCheckedAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.get('/admin/status');
      setChecks(res.data.checks);
      setCheckedAt(res.data.checkedAt);
    } catch (e: any) {
      setError(
        e?.response?.status === 404
          ? 'The store server is not answering. On Vercel, check that the latest deployment includes the api folder.'
          : apiError(e, 'The status check failed. The server may be missing FIREBASE_SERVICE_ACCOUNT.'),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run();
  }, []);

  const needed = checks?.filter((c) => !c.ok && !c.pending && !OPTIONAL.includes(c.id)) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          {checks === null ? 'Checking...' : needed.length === 0 ? 'Everything the store needs is switched on.' : `${needed.length} ${needed.length === 1 ? 'thing needs' : 'things need'} setting up before the store fully works.`}
        </p>
        <button onClick={run} disabled={busy} className={cn(buttonClass, 'border border-white/10 text-gray-300 hover:bg-white/5')}>
          <RefreshCcw size={14} className={busy ? 'animate-spin' : ''} /> Check again
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {checks && (
        <Card className="p-0 overflow-hidden">
          <ul className="divide-y divide-white/5">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-4 p-5">
                {c.ok ? (
                  <CheckCircle2 size={18} className="text-green-400 mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle size={18} className={cn('mt-0.5 shrink-0', OPTIONAL.includes(c.id) || c.pending ? 'text-gray-500' : 'text-luxury-gold')} />
                )}
                <div>
                  <div className="text-sm text-white">{c.label}</div>
                  <div className="text-sm text-gray-500 mt-0.5">{c.note}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {checkedAt && <p className="text-xs text-gray-600">Checked {new Date(checkedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
      <CashOnDelivery onSaved={run} />
    </div>
  );
}

/** Turns cash on delivery on or off and sets its limit and fee. */
function CashOnDelivery({ onSaved }: { onSaved: () => void }) {
  const [enabled, setEnabled] = useState(false);
  const [limit, setLimit] = useState('5000');
  const [fee, setFee] = useState('0');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    api.get('/admin/settings/payments')
      .then((res) => {
        setEnabled(Boolean(res.data.codEnabled));
        setLimit(String(res.data.codLimit));
        setFee(String(res.data.codFee));
        setLoaded(true);
      })
      .catch((e) => setMessage({ tone: 'error', text: apiError(e, 'Payment settings could not be loaded.') }));
  }, []);

  const save = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api.post('/admin/settings/payments', { codEnabled: enabled, codLimit: Number(limit), codFee: Number(fee) });
      setMessage({ tone: 'success', text: enabled ? 'Cash on delivery is on.' : 'Cash on delivery is off.' });
      onSaved();
    } catch (err) {
      setMessage({ tone: 'error', text: apiError(err, 'Settings could not be saved.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h3 className="text-sm text-white mb-1">Cash on delivery</h3>
      <p className="text-sm text-gray-500 mb-5">
        For rupee orders to Indian addresses. The courier collects the money, so you are paid only when the parcel is delivered.
        Customers can have at most 2 cash orders on the way at once.
      </p>
      {message && <div className="mb-4"><Notice tone={message.tone}>{message.text}</Notice></div>}
      <form onSubmit={save} className="grid sm:grid-cols-3 gap-4 items-end">
        <label className="flex items-center gap-3 text-sm text-gray-300 sm:col-span-3">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!loaded} className="accent-luxury-gold w-4 h-4" />
          Offer cash on delivery
        </label>
        <label className="block">
          <span className="text-xs text-gray-400">Largest order total (₹)</span>
          <input className={inputClass} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} disabled={!loaded} />
        </label>
        <label className="block">
          <span className="text-xs text-gray-400">Extra fee per order (₹)</span>
          <input className={inputClass} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} disabled={!loaded} />
        </label>
        <button type="submit" disabled={busy || !loaded} className={cn(buttonClass, 'bg-white text-black hover:bg-luxury-gold hover:text-white disabled:opacity-40')}>
          {busy ? 'Saving...' : 'Save'}
        </button>
      </form>
    </Card>
  );
}
