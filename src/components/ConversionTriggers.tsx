import { ShieldCheck, Truck, RotateCcw } from 'lucide-react';

/**
 * Honest trust messages only. The old "live acquisition" pop-ups showed invented
 * buyers and are illegal under UK (CMA / DMCC Act) and US (FTC) consumer law,
 * so they were removed. If you want social proof, show real recent orders or reviews.
 */
const MESSAGES = [
  { icon: ShieldCheck, text: 'Secure checkout with PayPal' },
  { icon: Truck, text: 'Tracked delivery to the UK & USA' },
  { icon: RotateCcw, text: '14-day returns' },
];

export function TrustBanner() {
  return (
    <div className="bg-luxury-gold py-1.5 px-6 flex items-center justify-center gap-8 overflow-hidden">
      {MESSAGES.map(({ icon: Icon, text }, i) => (
        <div key={text} className={`items-center gap-3 whitespace-nowrap ${i === 0 ? 'flex' : 'hidden sm:flex'}`}>
          <Icon size={12} className="text-black" />
          <span className="text-black text-[9px] uppercase tracking-[0.4em] font-black">{text}</span>
        </div>
      ))}
    </div>
  );
}
