import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import { Card, Notice, buttonClass } from './shared';

/** Messages from the Contact page and the newsletter list, live. */
export default function Inbox() {
  const [messages, setMessages] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubA = onSnapshot(
      query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setError('Contact messages could not be loaded. Deploy the latest Firestore rules.'),
    );
    const unsubB = onSnapshot(
      query(collection(db, 'subscribers'), orderBy('createdAt', 'desc'), limit(1000)),
      (snap) => setSubscribers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {},
    );
    return () => { unsubA(); unsubB(); };
  }, []);

  const markDone = (id: string, done: boolean) => updateDoc(doc(db, 'contact_messages', id), { status: done ? 'DONE' : 'NEW' }).catch(() => setError('Could not update the message.'));

  const exportCsv = () => {
    const csv = 'email,joined\n' + subscribers.map((s) => `${s.email},${s.createdAt?.seconds ? new Date(s.createdAt.seconds * 1000).toISOString() : ''}`).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'newsletter-subscribers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 mt-10">
      {error && <Notice tone="error">{error}</Notice>}
      <Card className="p-0 overflow-hidden">
        <div className="p-5 border-b border-white/5 flex justify-between items-baseline">
          <h3 className="font-display font-semibold text-lg">Contact form</h3>
          <span className="text-xs text-gray-500">{messages.filter((m) => m.status !== 'DONE').length} to answer</span>
        </div>
        {messages.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No messages yet.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {messages.map((m) => (
              <li key={m.id} className={cn('p-5 space-y-2', m.status === 'DONE' && 'opacity-50')}>
                <div className="flex flex-wrap justify-between gap-3 text-sm">
                  <span className="text-white">{m.name} <a href={`mailto:${m.email}?subject=Re: your message to Luxe Doow`} className="text-luxury-gold underline underline-offset-4 ml-2">{m.email}</a></span>
                  <span className="text-gray-500 text-xs">{m.createdAt?.seconds ? new Date(m.createdAt.seconds * 1000).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}{m.orderId && ` · order ${m.orderId}`}</span>
                </div>
                <p className="text-sm text-gray-300 whitespace-pre-line">{m.message}</p>
                <button onClick={() => markDone(m.id, m.status !== 'DONE')} className="text-xs text-luxury-accent hover:text-white">{m.status === 'DONE' ? 'Mark as not answered' : 'Mark as answered'}</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-semibold text-lg">Newsletter list</h3>
            <p className="text-sm text-gray-500 mt-1">{subscribers.length} {subscribers.length === 1 ? 'person has' : 'people have'} joined from the footer.</p>
          </div>
          <button onClick={exportCsv} disabled={subscribers.length === 0} className={cn(buttonClass, 'border border-white/15 text-gray-200 hover:bg-white/5 disabled:opacity-40')}>Download as CSV</button>
        </div>
      </Card>
    </div>
  );
}
