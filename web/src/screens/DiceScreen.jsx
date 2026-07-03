import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import BetInput from '../components/BetInput';
import { useApp } from '../context/AppContext';
import { request } from '../lib/api';
import { triggerHaptic } from '../lib/telegram';
import { formatCoins } from '../lib/format';

const faces = [1, 2, 3, 4, 5, 6];

export default function DiceScreen() {
  const { token, wallet, config, pushToast, refreshWallet } = useApp();
  const [bet, setBet] = useState(config?.roulette?.minBet || 10);
  const [prediction, setPrediction] = useState('under');
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const multipliers = useMemo(() => {
    const edge = Number(config?.houseEdge || 0.05);
    return {
      under: ((36 / 15) * (1 - edge)).toFixed(2),
      over: ((36 / 15) * (1 - edge)).toFixed(2),
      seven: ((36 / 6) * (1 - edge)).toFixed(2),
    };
  }, [config]);

  const play = async () => {
    setRolling(true);
    setResult(null);
    try {
      const data = await request('/api/games/dice/play', { method: 'POST', token, body: { bet, prediction } });
      setResult(data);
      setHistory((current) => [{ ...data, prediction, bet, created_at: new Date().toISOString() }, ...current].slice(0, 8));
      triggerHaptic(data.win ? 'success' : 'light');
      if (data.payout > 0) {
        pushToast(`Выигрыш ${formatCoins(data.payout)} монет`, 'success');
      } else {
        pushToast('Ставка не зашла', 'info');
      }
      await refreshWallet();
    } catch (error) {
      pushToast(error.message, 'error');
    } finally {
      setRolling(false);
    }
  };

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero">
        <div className="eyebrow">Кости</div>
        <h1>Две кости, один выстрел</h1>
        <p className="muted">Выбери меньше 7, ровно 7 или больше 7. Анимация кубиков и честный серверный бросок.</p>
      </GlassCard>

      <GlassCard className="game-panel">
        <BetInput value={bet} onChange={setBet} min={config?.roulette?.minBet || 10} balance={wallet?.balance || 0} />
        <div className="prediction-grid">
          {[
            ['under', 'Меньше 7', `×${multipliers.under}`],
            ['seven', 'Ровно 7', `×${multipliers.seven}`],
            ['over', 'Больше 7', `×${multipliers.over}`],
          ].map(([value, label, mult]) => (
            <motion.button
              key={value}
              whileTap={{ scale: 0.98 }}
              className={`prediction-card ${prediction === value ? 'is-selected' : ''}`}
              onClick={() => setPrediction(value)}
            >
              <div>{label}</div>
              <span>{mult}</span>
            </motion.button>
          ))}
        </div>
        <Button onClick={play} disabled={rolling || bet > (wallet?.balance || 0)}>Бросить кости</Button>
      </GlassCard>

      <div className="dice-stage shell-panel">
        <div className="dice-row">
          <Die face={rolling ? faces[Math.floor(Math.random() * faces.length)] : result?.die1 || 1} rolling={rolling} />
          <Die face={rolling ? faces[Math.floor(Math.random() * faces.length)] : result?.die2 || 1} rolling={rolling} />
        </div>
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div
              key={`${result.die1}-${result.die2}-${result.sum}`}
              className={`dice-result ${result.win ? 'win' : 'lose'}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <div>Сумма: <strong>{result.sum}</strong></div>
              <div>{result.win ? `Победа +${formatCoins(result.payout)}` : 'Без выигрыша'}</div>
              <div className="muted">Баланс: {formatCoins(result.balance)}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <GlassCard className="section-card">
        <div className="section__head"><h2>История бросков</h2></div>
        <div className="mini-list">
          {history.length ? history.map((item, index) => (
            <div key={index} className="history-row">
              <span>{item.die1} + {item.die2}</span>
              <span>{item.win ? 'Выигрыш' : 'Поражение'}</span>
              <span className={item.payout > 0 ? 'amount-positive' : 'amount-negative'}>{item.payout > 0 ? '+' : ''}{formatCoins(item.payout)}</span>
            </div>
          )) : <div className="muted">Сделайте первый бросок.</div>}
        </div>
      </GlassCard>
    </div>
  );
}

function Die({ face, rolling }) {
  return (
    <motion.div
      className="die"
      animate={rolling ? { rotate: [0, 180, 360, 540], y: [0, -8, 0], scale: [1, 1.06, 1] } : { rotate: 0 }}
      transition={rolling ? { duration: 0.8, ease: 'easeOut' } : { duration: 0.2 }}
    >
      {renderPips(face)}
    </motion.div>
  );
}

function renderPips(face) {
  const patterns = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  return (
    <div className="die-grid">
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={`pip ${patterns[face].includes(index) ? 'is-on' : ''}`} />
      ))}
    </div>
  );
}
