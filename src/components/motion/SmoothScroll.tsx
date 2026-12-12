import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, useScroll, useSpring, useReducedMotion } from 'motion/react';
import Lenis from 'lenis';

let lenis: Lenis | null = null;

/** Inertial smooth scrolling (off when the visitor asks for reduced motion). */
export function SmoothScroll() {
  const reduce = useReducedMotion();
  const { pathname } = useLocation();

  useEffect(() => {
    if (reduce) return;
    lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.9 });
    let raf = 0;
    const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); lenis = null; };
  }, [reduce]);

  // Jump to top on page change.
  useEffect(() => {
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

/** Thin brass line along the top edge showing how far down the page you are. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return (
    <motion.div
      aria-hidden
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2px] origin-left bg-luxury-gold z-[300] pointer-events-none"
    />
  );
}
