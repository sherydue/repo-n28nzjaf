import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';

const nav = [
  { id: 'lobby', label: 'Главная', icon: '⌂' },
  { id: 'roulette', label: 'Рулетка', icon: '◎' },
  { id: 'dice', label: 'Кости', icon: '⚂' },
  { id: 'honeycomb', label: 'Соты', icon: '⬢' },
  { id: 'wallet', label: 'Кошелёк', icon: '◉' },
];

export default function BottomNav() {
  const { screen, setScreen, user } = useApp();
  const items = user?.is_admin ? [...nav, { id: 'admin', label: 'Админ', icon: '⚙' }] : nav;

  return (
    <nav className="bottom-nav shell-panel" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const active = screen === item.id;
        return (
          <motion.button
            key={item.id}
            whileTap={{ scale: 0.96 }}
            className={`bottom-nav__item ${active ? 'is-active' : ''}`}
            onClick={() => setScreen(item.id)}
          >
            <span className="bottom-nav__icon">{item.icon}</span>
            <span>{item.label}</span>
          </motion.button>
        );
      })}
    </nav>
  );
}
