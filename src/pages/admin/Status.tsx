import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, RefreshCcw } from 'lucide-react';
import { api, apiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass } from './shared';

interface Check {
  id: string;
  label: string;
  ok: boolean;
  /** True when the check can't be judged yet, like order emails before the first order. */
  pending?: boolean;
  note: string;
}

const OPTIONAL = ['cj', 'ai'];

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
    </div>
  );
}
