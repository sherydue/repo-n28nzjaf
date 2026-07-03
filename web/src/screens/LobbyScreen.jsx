import { useMemo } from 'react';
import { motion } from 'framer-motion';
import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import CoinAmount from '../components/CoinAmount';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatCoins, transactionLabel } from '../lib/format';

const games = [
  { id: 'roulette', title: 'Рулетка', subtitle: 'Главный джекпот-раунд', icon: '◎', accent: 'violet' },
  { id: 'dice', title: 'Кости', subtitle: 'Меньше / Ровно / Больше 7', icon: '⚂', accent: 'cyan' },
  { id: 'honeycomb', title: 'Соты', subtitle: 'Поднимайся, не попав в бомбу', icon: '⬢', accent: 'gold' },
];

export default function LobbyScreen() {
  const { user, wallet, setScreen, openPromoModal } = useApp();
  const recent = wallet?.transactions?.slice(0, 4) || [];

  const balanceGreeting = useMemo(() => {
    const name = user?.first_name || 'игрок';
    return `Привет, ${name}`;
  }, [user]);

  return (
    <div className="stack-xl">
      <GlassCard className="hero-card">
        <div className="hero-card__bg" />
        <div className="hero-card__top">
          <Avatar user={user} size={56} />
          <div className="hero-card__copy">
            <div className="eyebrow">TG Arena</div>
            <h1>{balanceGreeting}</h1>
            <p className="muted">Единый баланс для игр.</p>
          </div>
        </div>
        <div className="hero-card__balance">
          <span className="muted">Текущий баланс</span>
          <CoinAmount value={wallet?.balance || 0} className="hero-balance" />
        </div>
        <div className="hero-card__actions">
          <Button onClick={openPromoModal}>Пополнить</Button>
          <Button variant="ghost" onClick={() => setScreen('roulette')}>К Рулетке</Button>
        </div>
      </GlassCard>

      <section className="section">
        <div className="section__head">
          <h2>Игры</h2>
        </div>
        <div className="game-grid">
          {games.map((game) => (
            <motion.button
              key={game.id}
              whileHover={{ y: -4, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className={`game-card game-card--${game.accent}`}
              onClick={() => setScreen(game.id)}
            >
              <div className="game-card__icon">{game.icon}</div>
              <div>
                <h3>{game.title}</h3>
                <p>{game.subtitle}</p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section__head">
          <h2>Недавняя активность</h2>
        </div>
        <div className="activity-list">
          {recent.length ? recent.map((row) => (
            <GlassCard key={row.id} className="activity-row">
              <div>
                <div className="activity-row__title">{transactionLabel(row.type)}</div>
                <div className="muted">{formatDateTime(row.created_at)}</div>
              </div>
              <div className={row.amount >= 0 ? 'amount-positive' : 'amount-negative'}>
                {row.amount >= 0 ? '+' : ''}{formatCoins(row.amount)}
              </div>
            </GlassCard>
          )) : <div className="muted">Пока нет операций.</div>}
        </div>
      </section>
    </div>
  );
}
