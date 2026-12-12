import { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, orderBy, query, Timestamp } from 'firebase/firestore';
import { MessageSquare, Send, RefreshCcw } from 'lucide-react';
import { db } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import { Card, Notice, inputClass } from './shared';

interface Conversation {
  uid: string;
  name: string;
  last: any;
  messages: any[];
}

export default function Support() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'customer_chats'), orderBy('timestamp', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        const grouped: Record<string, any[]> = {};
        snap.docs.forEach((d) => {
          const m: any = { id: d.id, ...d.data() };
          const uid = (m.participants || []).find((p: string) => p !== 'SUPPORT');
          if (uid) (grouped[uid] = grouped[uid] || []).push(m);
        });
        const list = Object.entries(grouped).map(([uid, messages]) => ({
          uid,
          name: messages.find((m) => m.senderId === uid)?.senderName || 'Customer',
          last: messages[messages.length - 1],
          messages,
        }));
        list.sort((a, b) => (b.last?.timestamp?.seconds ?? 0) - (a.last?.timestamp?.seconds ?? 0));
        setConversations(list);
      },
      () => setError('Messages could not be loaded.'),
    );
  }, []);

  const send = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!reply.trim() || !active) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'customer_chats'), {
        text: reply.trim().slice(0, 2000),
        senderId: 'SUPPORT',
        senderName: 'Luxe Doow support',
        participants: [active, 'SUPPORT'],
        timestamp: Timestamp.now(),
        isAI: false,
      });
      setReply('');
    } catch {
      setError('Your reply could not be sent.');
    } finally {
      setSending(false);
    }
  };

  const selected = conversations.find((c) => c.uid === active);

  return (
    <div className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid md:grid-cols-[280px_1fr] gap-4 md:h-[620px]">
        <Card className="p-2 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="py-16 text-center text-gray-500 text-sm">
              <MessageSquare size={24} className="mx-auto mb-3 opacity-40" />
              No customer messages yet.
            </div>
          ) : (
            conversations.map((c) => (
              <button key={c.uid} onClick={() => setActive(c.uid)} className={cn('w-full text-left rounded-xl p-4 transition-colors', active === c.uid ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]')}>
                <div className="flex justify-between gap-2">
                  <span className="text-sm text-white truncate">{c.name}</span>
                  <span className="text-xs text-gray-600 shrink-0">{c.last?.timestamp?.toDate?.().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                </div>
                <p className="text-xs text-gray-500 truncate mt-1">{c.last?.senderId === 'SUPPORT' ? 'You: ' : ''}{c.last?.text}</p>
              </button>
            ))
          )}
        </Card>

        <Card className="p-0 flex flex-col min-h-[420px]">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-sm text-gray-500">Pick a conversation to reply.</div>
          ) : (
            <>
              <div className="px-6 py-4 border-b border-white/5 text-sm">{selected.name}</div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {selected.messages.map((m) => (
                  <div key={m.id} className={cn('max-w-[75%]', m.senderId === 'SUPPORT' ? 'ml-auto text-right' : '')}>
                    <div className={cn('inline-block rounded-2xl px-4 py-2.5 text-sm text-left', m.senderId === 'SUPPORT' ? 'bg-luxury-gold text-black' : 'bg-white/[0.06] text-gray-200')}>{m.text}</div>
                    <div className="text-[11px] text-gray-600 mt-1">{m.timestamp?.toDate?.().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={send} className="p-4 border-t border-white/5 flex gap-3">
                <input className={inputClass} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" maxLength={2000} />
                <button type="submit" disabled={sending || !reply.trim()} aria-label="Send reply" className="shrink-0 rounded-full w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-luxury-gold disabled:opacity-40">
                  {sending ? <RefreshCcw size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
