import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';

const format = (ms) => {
  const safe = Math.max(0, ms);
  const totalSeconds = Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export default function Countdown({ endsAt, className = '' }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = useMemo(() => Math.max(0, new Date(endsAt || Date.now()).getTime() - now), [endsAt, now]);
  const pct = useMemo(() => {
    if (!endsAt) return 0;
    const end = new Date(endsAt).getTime();
    const total = Math.max(1, end - (end - 1000));
    return Math.min(100, Math.max(0, (remaining / total) * 100));
  }, [endsAt, remaining]);

  return (
    <div className={`countdown ${className}`.trim()}>
      <div className="countdown__label">До конца раунда</div>
      <div className="countdown__time">{format(remaining)}</div>
      <div className="countdown__bar">
        <motion.div className="countdown__fill" initial={{ width: '100%' }} animate={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
