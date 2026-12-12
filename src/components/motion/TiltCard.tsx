import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useMotionTemplate, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  /** Max tilt in degrees. */
  max?: number;
}

/**
 * Tilts toward the pointer in 3D and moves a soft sheen across the glass,
 * as if you were leaning over a display case. Mouse/pen only; touch and
 * reduced-motion visitors get a still card.
 */
export const TiltCard: React.FC<TiltCardProps> = ({ children, className, max = 9 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 180, damping: 18, mass: 0.4 };
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), spring);
  const glareX = useTransform(px, v => `${v * 100}%`);
  const glareY = useTransform(py, v => `${v * 100}%`);
  const sheen = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgb(255 243 214 / 0.22), transparent 55%)`;

  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType === 'touch' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => { px.set(0.5); py.set(0.5); };

  return (
    <div style={{ perspective: 1100 }} className={className}>
      <motion.div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={reset}
        style={reduce ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative will-change-transform"
      >
        {children}
        {!reduce && (
          <motion.div
            aria-hidden
            style={{ background: sheen }}
            className={cn('pointer-events-none absolute inset-0 mix-blend-screen opacity-0 transition-opacity duration-300 [div:hover>&]:opacity-100')}
          />
        )}
      </motion.div>
    </div>
  );
}
