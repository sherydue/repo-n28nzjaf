import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';

const icons = {
  info: 'i',
  success: '✓',
  error: '!',
  warning: '⚠',
};

export default function ToastViewport() {
  const { toasts } = useApp();
  return (
    <div className="toast-viewport">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast toast-${toast.kind}`}
            initial={{ y: 20, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0, scale: 0.96 }}
            layout
          >
            <div className="toast__icon">{icons[toast.kind] || '•'}</div>
            <div className="toast__body">{toast.message}</div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
