import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { BarChart3, Package, ShoppingBag, MessageSquare, Truck, Activity } from 'lucide-react';
import { cn } from '../lib/utils';
import { usePageMeta } from '../hooks/usePageMeta';
import Overview from './admin/Overview';
import Products from './admin/Products';
import Orders from './admin/Orders';
import Dropshipping from './admin/Dropshipping';
import Support from './admin/Support';
import Inbox from './admin/Inbox';
import Status from './admin/Status';

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3, intro: 'Sales and stock, from your real orders.' },
  { id: 'orders', label: 'Orders', icon: ShoppingBag, intro: 'Send orders to CJ, pay for them, follow tracking, refund.' },
  { id: 'products', label: 'Products', icon: Package, intro: 'Add, edit, hide and remove what you sell.' },
  { id: 'dropshipping', label: 'Dropshipping', icon: Truck, intro: 'Find CJ products, import them priced by your rules, and let paid orders go to CJ by themselves.' },
  { id: 'support', label: 'Messages', icon: MessageSquare, intro: 'Chats, contact form messages and your newsletter list.' },
  { id: 'status', label: 'Store status', icon: Activity, intro: 'What the live store has switched on, checked just now.' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function SellerDashboard() {
  const [tab, setTab] = useState<TabId>('overview');
  usePageMeta('Store admin');

  // Lets this account upload product photos (Storage checks an admin flag on the sign-in token).
  useEffect(() => {
    api.post('/admin/claims')
      .then((res) => (res.data?.refreshToken ? auth.currentUser?.getIdToken(true) : undefined))
      .catch(() => { /* uploads will explain the problem if it matters */ });
  }, []);
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="pt-28 md:pt-32 px-4 md:px-12 pb-24 max-w-[1400px] mx-auto">
      <div className="mb-8">
        <div className="text-xs text-luxury-gold mb-2">Store admin</div>
        <h1 className="text-3xl md:text-4xl font-display font-bold tracking-[-0.03em]">{current.label}</h1>
        <p className="text-sm text-gray-500 mt-2">{current.intro}</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-8 border-b border-white/5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 text-sm whitespace-nowrap transition-colors',
              tab === t.id ? 'bg-white text-black' : 'text-gray-400 hover:text-white hover:bg-white/5',
            )}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <Overview />}
      {tab === 'orders' && <Orders />}
      {tab === 'products' && <Products />}
      {tab === 'dropshipping' && <Dropshipping />}
      {tab === 'support' && <><Support /><Inbox /></>}
      {tab === 'status' && <Status />}
    </div>
  );
}
