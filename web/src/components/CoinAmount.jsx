import { useEffect, useMemo, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { formatCoins } from '../lib/format';

export default function CoinAmount({ value = 0, className = '' }) {
  const motionValue = useMotionValue(value);
  const spring = useSpring(motionValue, { stiffness: 90, damping: 20 });
  const rounded = useTransform(spring, (latest) => Math.round(latest));
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    motionValue.set(value);
  }, [motionValue, value]);

  useEffect(() => {
    const unsub = rounded.on('change', (latest) => setDisplay(latest));
    return () => unsub();
  }, [rounded]);

  const formatted = useMemo(() => formatCoins(display), [display]);

  return (
    <motion.span className={`coin-amount ${className}`.trim()}>
      <span className="coin-amount__icon">◉</span>
      <span>{formatted}</span>
    </motion.span>
  );
}
