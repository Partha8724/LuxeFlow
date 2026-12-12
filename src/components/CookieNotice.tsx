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
    <div role="region" aria-label="Cookie notice" className="fixed bottom-0 inset-x-0 z-[150] bg-luxury-black/95 backdrop-blur border-t border-luxury-white/10 px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-center gap-3 sm:gap-6">
      <p className="text-xs text-luxury-white/60 leading-relaxed">
        We only use essential storage to keep you signed in, remember your basket and process payments. No tracking or ad cookies.{' '}
        <Link to="/privacy" className="text-luxury-gold underline">Privacy policy</Link>
      </p>
      <button onClick={dismiss} className="self-start sm:self-auto px-4 py-1.5 border border-luxury-white/20 text-xs text-luxury-white hover:bg-luxury-white hover:text-luxury-black transition-colors">
        Got it
      </button>
    </div>
  );
}
