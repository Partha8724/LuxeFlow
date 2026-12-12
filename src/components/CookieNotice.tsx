import { useState } from 'react';
import { Link } from 'react-router-dom';

const KEY = 'luxe_cookie_notice_v1';

/**
 * The site only uses strictly necessary storage (sign-in, basket, PayPal),
 * which doesn't need consent under UK/EU rules — but users must be told.
 * If you add analytics or ad pixels later, replace this with a real consent banner
 * and only load those scripts after the user accepts.
 */
export function CookieNotice() {
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  });
  if (hidden) return null;

  const dismiss = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    setHidden(true);
  };

  return (
    <div role="region" aria-label="Cookie notice" className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-[150] bg-[#0a0a0a] border border-white/10 p-5 shadow-2xl">
      <p className="text-xs text-gray-400 leading-relaxed">
        We only use essential storage to keep you signed in, remember your basket and process payments. No tracking or ad cookies.{' '}
        <Link to="/privacy" className="text-luxury-gold underline">Privacy policy</Link>
      </p>
      <button onClick={dismiss} className="mt-4 px-5 py-2 border border-white/10 text-[10px] uppercase tracking-widest hover:bg-white hover:text-black transition-all">
        OK
      </button>
    </div>
  );
}
