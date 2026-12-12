import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useScroll, useMotionValueEvent, useSpring } from 'motion/react';

/**
 * Turns a product as the visitor scrolls, the way Apple's product pages do:
 * the section pins to the screen and scroll position picks which photo of a
 * full turn is drawn on a canvas. Normal scrolling always works; nothing is hijacked.
 * The parent only renders this on larger screens without reduced motion.
 */
export const TurnScene: React.FC<{ frames: string[]; name: string }> = ({ frames, name }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const images = useRef<(HTMLImageElement | null)[]>([]);
  const current = useRef(0);
  const raf = useRef(0);
  const [ready, setReady] = useState(false);
  const n = frames.length;

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const bar = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });

  /** Draws frame i, or the nearest frame that has loaded so far. */
  const draw = useCallback((i: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let img: HTMLImageElement | null = null;
    for (let d = 0; d < n && !img; d++) {
      const a = images.current[i - d];
      const b = images.current[i + d];
      img = (a && a.complete && a.naturalWidth ? a : null) || (b && b.complete && b.naturalWidth ? b : null);
    }
    if (!img) return;
    const { width, height } = canvas;
    const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
  }, [n]);

  // Load the first frame now and the rest in order, so the start of the turn is ready first.
  useEffect(() => {
    let cancelled = false;
    images.current = new Array(n).fill(null);
    const load = (i: number) => new Promise<void>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!cancelled) {
          images.current[i] = img;
          if (i === 0) setReady(true);
          if (Math.abs(i - current.current) <= 1) draw(current.current);
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = frames[i];
    });
    (async () => {
      await load(0);
      for (let start = 1; start < n && !cancelled; start += 6) {
        await Promise.all(Array.from({ length: Math.min(6, n - start) }, (_, k) => load(start + k)));
      }
    })();
    return () => { cancelled = true; };
  }, [frames, n, draw]);

  // Keep the canvas sharp on high-density screens.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      draw(current.current);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw]);

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const i = Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))));
    if (i === current.current) return;
    current.current = i;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => draw(i));
  });

  return (
    <section ref={sectionRef} style={{ height: '320vh' }} className="relative" aria-label={`${name}, seen from every side`}>
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col items-center justify-center px-6">
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 35% 55% at 50% 30%, rgb(255 243 214 / 0.10), transparent 70%)' }} />
        <h2 className="relative font-display font-bold text-4xl md:text-6xl text-luxury-white tracking-[-0.03em] text-center">Every angle, in your hands</h2>
        <p className="relative mt-3 text-luxury-white/60 text-center">Keep scrolling to turn it all the way round.</p>
        <div className="relative mt-8 w-full max-w-3xl aspect-[4/3]">
          <canvas ref={canvasRef} className="w-full h-full" role="img" aria-label={`${name}, turning`} />
          {!ready && <div className="absolute inset-0 flex items-center justify-center text-sm text-luxury-white/50">Lighting the case…</div>}
          <div aria-hidden className="absolute -bottom-6 left-1/2 -translate-x-1/2 w-2/3 h-10" style={{ background: 'radial-gradient(ellipse at center, rgb(0 0 0 / 0.7), transparent 70%)' }} />
        </div>
        <div className="relative mt-12 w-full max-w-md h-[2px] bg-luxury-white/15" aria-hidden>
          <motion.div style={{ scaleX: bar }} className="absolute inset-0 origin-left bg-luxury-gold" />
        </div>
      </div>
    </section>
  );
};
