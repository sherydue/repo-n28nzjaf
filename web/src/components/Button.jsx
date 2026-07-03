import { motion } from 'framer-motion';

export default function Button({ children, variant = 'primary', className = '', ...props }) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      className={`button button-${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </motion.button>
  );
}
