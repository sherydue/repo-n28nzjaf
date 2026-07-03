import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import CoinAmount from '../components/CoinAmount';
import BetInput from '../components/BetInput';
import Countdown from '../components/Countdown';
import { useApp } from '../context/AppContext';
import { request } from '../lib/api';
import { formatCoins, formatDateTime } from '../lib/format';
import { triggerHaptic } from '../lib/telegram';
import { useManagedSocket } from '../lib/ws';

const defaultRound = {
  status: 'loading',
  participants: [],
  total_pot: 0,
};

export default function RouletteScreen() {
  const { token, wallet, config, pushToast, refreshWallet } = useApp();
  const [round, setRound] = useState(defaultRound);
  const [history, setHistory] = useState([]);
  const [bet, setBet] = useState(config?.roulette?.minBet || 10);
  const [connected, setConnected] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [spinPayload, setSpinPayload] = useState(null);

  useEffect(() => {
    request('/api/games/roulette/current').then(setRound).catch(() => null);
    request('/api/games/roulette/history').then(setHistory).catch(() => null);
  }, []);

  const socketConnected = useManagedSocket({
    enabled: true,
    onMessage: (data) => {
      if (data.event === 'round:snapshot' || data.event === 'round:update' || data.event === 'round:new') {
        setRound((prev) => ({ ...prev, ...data.payload }));
        if (data.event === 'round:new') {
          setSpinPayload(null);
        }
      }
      if (data.event === 'round:spin') {
        setSpinPayload(data.payload);
        setRound((prev) => ({ ...prev, status: 'spinning', winner_user_id: data.payload.winner_user.id, winning_ticket: data.payload.winning_ticket, total_pot: data.payload.total_pot }));
        triggerHaptic('medium');
      }
      if (data.event === 'round:ended') {
        setRound((prev) => ({ ...prev, status: 'ended', server_seed: data.payload.server_seed, cancelled: data.payload.cancelled }));
        request('/api/games/roulette/history').then(setHistory).catch(() => null);
      }
    },
  });

  useEffect(() => {
    setConnected(socketConnected);
  }, [socketConnected]);

  useEffect(() => {
    const poll = window.setInterval(() => {
      request('/api/games/roulette/current').then(setRound).catch(() => null);
    }, 12000);
    return () => {
      window.clearInterval(poll);
    };
  }, []);

  const participantTotals = useMemo(() => {
    const participants = round.participants || [];
    const total = participants.reduce((sum, item) => sum + item.amount, 0) || 1;
    return participants.map((participant) => ({
      ...participant,
      share: ((participant.amount / total) * 100).toFixed(1),
    }));
  }, [round.participants]);

  const join = async () => {
    try {
      const data = await request('/api/games/roulette/join', { method: 'POST', token, body: { amount: bet } });
      setRound(data);
      triggerHaptic('light');
      pushToast(`Вы в игре на ${formatCoins(bet)}`, 'success');
      await refreshWallet();
    } catch (error) {
      pushToast(error.message, 'error');
    }
  };

  const isBetting = round.status === 'betting';
  const isSpinning = round.status === 'spinning';
  const isEnded = round.status === 'ended';

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero roulette-hero">
        <div>
          <div className="eyebrow">Рулетка</div>
          <h1>Главный раунд платформы</h1>
          <p className="muted">Ваша задача — успеть зайти в раунд, а потом смотреть, как лента честно приходит к победителю.</p>
        </div>
        <div className={`net-badge ${connected ? 'live' : ''}`}>{connected ? 'WS ON' : 'WS…'}</div>
      </GlassCard>

      <GlassCard className="roulette-stage">
        <div className="roulette-stage__header">
          <Countdown endsAt={round.endsAt} />
          <div className="pot-box">
            <div className="muted">Призовой фонд</div>
            <CoinAmount value={round.total_pot || 0} className="pot-box__amount" />
          </div>
        </div>

        {isBetting ? (
          <div className="roulette-bet-panel">
            <BetInput value={bet} onChange={setBet} min={config?.roulette?.minBet || 10} balance={wallet?.balance || 0} />
            <Button onClick={join} disabled={bet > (wallet?.balance || 0)}>Присоединиться</Button>
          </div>
        ) : null}

        <div className="roulette-participants">
          {participantTotals.length ? participantTotals.map((participant) => (
            <motion.div key={participant.user.id} layout className="participant-chip">
              <Avatar user={participant.user} size={38} />
              <div className="participant-chip__meta">
                <strong>{participant.user.first_name || participant.user.username || 'Игрок'}</strong>
                <span>{participant.amount} монет · {participant.share}%</span>
              </div>
            </motion.div>
          )) : <div className="muted">Пока никто не зашёл в раунд.</div>}
        </div>
      </GlassCard>

      {isSpinning && spinPayload ? (
        <SpinTrack payload={spinPayload} winnerTicket={round.winning_ticket} />
      ) : null}

      {isEnded ? (
        <GlassCard className="roulette-ended">
          {round.cancelled ? (
            <>
              <div className="eyebrow">Раунд отменён</div>
              <h2>Ставки возвращены</h2>
            </>
          ) : (
            <>
              <div className="eyebrow">Победитель</div>
              <div className="winner-pill winner-pill--ended">
                <Avatar user={spinPayload?.winner_user || { id: round.winner_user_id, first_name: `Игрок #${round.winner_user_id || ''}` }} size={46} />
                <div>
                  <strong>{spinPayload?.winner_user?.first_name || spinPayload?.winner_user?.username || `Игрок #${round.winner_user_id || ''}`}</strong>
                  <span>{spinPayload ? `выиграл ${formatCoins(spinPayload.payout)} монет` : 'Раунд завершён'}</span>
                </div>
              </div>
            </>
          )}
          <div className="fair-box">
            <div><span className="muted">Hash</span><code>{round.server_seed_hash || round.hash}</code></div>
            <div><span className="muted">Seed</span><code>{round.server_seed || '—'}</code></div>
          </div>
        </GlassCard>
      ) : null}

      <GlassCard className="section-card">
        <div className="section__head">
          <h2>Честная игра</h2>
          <button className="link-button" onClick={() => setHistoryOpen((value) => !value)}>{historyOpen ? 'Скрыть историю' : 'История'}</button>
        </div>
        <p className="muted">Сервер публикует hash до старта и раскрывает seed после раунда. Победитель выбирается из ticket-ленты одинаково для всех клиентов.</p>
        <AnimatePresence>
          {historyOpen ? (
            <motion.div className="mini-list" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {history.map((item) => (
                <div key={item.id} className="history-row">
                  <span>Раунд #{item.id}</span>
                  <span>{item.winner_user ? item.winner_user.first_name || item.winner_user.username || `#${item.winner_user.id}` : '—'}</span>
                  <span className="muted">{formatDateTime(item.ended_at)}</span>
                </div>
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </GlassCard>
    </div>
  );
}

function SpinTrack({ payload, winnerTicket }) {
  const repeated = useMemo(() => {
    const base = payload.strip.length ? payload.strip : [{ user: payload.winner_user }];
    return Array.from({ length: 8 }, () => base).flat();
  }, [payload]);

  const safeIndex = Math.max(0, Math.min(repeated.length - 1, (winnerTicket || 1) + repeated.length * 2));
  const offset = typeof window !== 'undefined' ? Math.max(0, safeIndex * 82 - window.innerWidth / 2 + 48) : 0;

  return (
    <GlassCard className="spin-card">
      <div className="spin-card__pointer" />
      <div className="spin-card__track-shell">
        <motion.div
          className="spin-card__track"
          animate={{ x: -offset }}
          transition={{ duration: 2.8, ease: [0.12, 0.8, 0.18, 1] }}
        >
          {repeated.map((entry, index) => (
            <motion.div
              key={`${entry.user?.id || 'u'}-${index}`}
              className={`spin-tile ${index === safeIndex ? 'is-center' : ''}`}
              animate={index === safeIndex ? { scale: [1, 1.12, 1.04], filter: ['blur(0px)', 'blur(0px)'] } : { scale: 1 }}
            >
              <Avatar user={entry.user} size={46} />
            </motion.div>
          ))}
        </motion.div>
      </div>
      <div className="spin-card__reveal">
        <div className="winner-pill">
          <Avatar user={payload.winner_user} size={40} />
          <div>
            <strong>{payload.winner_user?.first_name || payload.winner_user?.username || 'Победитель'}</strong>
            <span>выиграл {formatCoins(payload.payout)} монет</span>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
