import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../../hooks/useAppContext';

/**
 * React Bits inspired GradientText: soft organic forest-to-lime typography.
 */
export function GradientText({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`bg-gradient-to-r from-[#143C2B] via-[#28794C] to-[#5D8A3C] dark:from-[#E7F0DF] dark:via-[#A7C768] dark:to-[#5FBF87] bg-clip-text text-transparent ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * React Bits inspired BlurText: gentle headline reveal honoring reduced-motion.
 */
export function BlurText({
  children,
  text,
  className = '',
}: {
  children?: React.ReactNode;
  text?: string;
  className?: string;
}) {
  const { prefersReducedMotion } = useApp();
  const content = children ?? text;
  if (prefersReducedMotion) {
    return <span className={className}>{content}</span>;
  }

  return (
    <motion.span
      initial={{ opacity: 0, filter: 'blur(6px)', y: 8 }}
      animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className={`inline-block ${className}`}
    >
      {content}
    </motion.span>
  );
}

/**
 * React Bits inspired ScrollReveal: reveals sections smoothly when entering viewport.
 */
export function ScrollReveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const { prefersReducedMotion } = useApp();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{ duration: 0.45, delay, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * React Bits inspired SpotlightCard: subtle earthy radial highlight on pointer hover/focus.
 */
export function SpotlightCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const { prefersReducedMotion } = useApp();

  return (
    <div
      onMouseMove={(e) => {
        if (prefersReducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseLeave={() => setPos(null)}
      className={`cl-card relative overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 p-6 ${className}`}
      style={
        pos && !prefersReducedMotion
          ? {
              backgroundImage: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(167, 199, 104, 0.16), transparent 70%)`,
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}

/**
 * React Bits inspired CountUp: animates real database numbers smoothly (never invents stats).
 */
export function CountUp({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  const { prefersReducedMotion } = useApp();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplay(value);
      return;
    }
    const start = prevRef.current;
    const diff = value - start;
    if (diff === 0) {
      setDisplay(value);
      return;
    }
    const duration = 650;
    const startedAt = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, prefersReducedMotion]);

  return <span className={className}>{display.toLocaleString('en-IN')}</span>;
}

/**
 * Lightweight GooeyNav-inspired segmented pill selector for accessible filtering/tabs.
 */
export function GooeyNav<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <nav
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-[var(--bg-sage)] p-1.5 border border-[var(--border-subtle)]"
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`cl-touch relative rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--brand-forest)] text-white dark:text-[#0C1B14] shadow-sm'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/70'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
