import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import GlassCard from '../components/GlassCard';
import Button from '../components/Button';
import BetInput from '../components/BetInput';
import { useApp } from '../context/AppContext';
import { request } from '../lib/api';
import { formatCoins } from '../lib/format';
import { triggerHaptic } from '../lib/telegram';

export default function HoneycombScreen() {
  const { token, wallet, config, pushToast, refreshWallet } = useApp();
  const [active, setActive] = useState(null);
  const [bet, setBet] = useState(config?.roulette?.minBet || 10);
  const [busy, setBusy] = useState(false);
  const [board, setBoard] = useState([]);
  const [flash, setFlash] = useState(null);
  const rowRefs = useRef(new Map());

  const rows = config?.honeycomb?.rows || 9;
  const cols = config?.honeycomb?.cols || 3;

  useEffect(() => {
    const load = async () => {
      try {
        const data = await request('/api/games/honeycomb/active', { token });
        if (data?.game) {
          setActive(data.game);
          setBoard(data.game.revealed || []);
        }
      } catch {
        // silent
      }
    };
    load();
  }, [token]);

  useEffect(() => {
    if (!active) return undefined;
    const raf = window.requestAnimationFrame(() => {
      const row = rowRefs.current.get(active.current_row);
      row?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [active?.current_row, active?.gameId]);

  const currentMultiplier = active?.multiplier || 1;
  const nextMultiplier = useMemo(() => Number((currentMultiplier * (cols / (cols - 1)) * (1 - (config?.houseEdge || 0.05))).toFixed(3)), [cols, config?.houseEdge, currentMultiplier]);

  const start = async () => {
    setBusy(true);
    try {
      const data = await request('/api/games/honeycomb/start', { method: 'POST', token, body: { bet } });
      setActive({ ...data, bet, rows_total: rows, cols, current_row: 0, revealed: [], multiplier: 1 });
      setBoard([]);
      triggerHaptic('light');
      pushToast('Игра началась', 'success');
      await refreshWallet();
    } catch (error) {
      pushToast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const reveal = async (col) => {
    if (!active || busy) return;
    setBusy(true);
    try {
      const data = await request('/api/games/honeycomb/reveal', { method: 'POST', token, body: { gameId: active.gameId, col } });
      if (data.safe) {
        const revealedCell = { row: active.current_row, col, bomb: false };
        const nextRow = data.nextRow;
        setBoard((current) => {
          const updated = [...current, revealedCell];
          if (!data.finished) return updated;
          return Array.from({ length: rows }, (_, row) => updated.find((cell) => cell.row === row) || { row, col: data.fullBombs[row], bomb: true, hidden: true });
        });
        setActive((current) => ({ ...current, current_row: nextRow, multiplier: data.multiplier, revealed: [...(current.revealed || []), revealedCell] }));
        setFlash({ type: 'safe', row: active.current_row, col });
        triggerHaptic('light');
        if (data.finished) {
          pushToast(`Автозабор ${formatCoins(data.payout)}`, 'success');
          setActive(null);
          await refreshWallet();
        }
      } else {
        setBoard(Array.from({ length: rows }, (_, row) => ({ row, col: data.fullBombs[row], bomb: true, hidden: true })));
        setFlash({ type: 'bomb', row: active.current_row, col, bombCol: data.bombCol });
        pushToast('Бомба! Ставка потеряна', 'error');
        triggerHaptic('heavy');
        setActive(null);
        await refreshWallet();
      }
    } catch (error) {
      pushToast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cashout = async () => {
    if (!active) return;
    setBusy(true);
    try {
      const data = await request('/api/games/honeycomb/cashout', { method: 'POST', token, body: { gameId: active.gameId } });
      pushToast(`Забрано ${formatCoins(data.payout)}`, 'success');
      setBoard(Array.from({ length: rows }, (_, row) => ({ row, col: data.fullBombs[row], bomb: true, hidden: true })));
      setFlash({ type: 'cashout' });
      triggerHaptic('success');
      setActive(null);
      await refreshWallet();
    } catch (error) {
      pushToast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-xl">
      <GlassCard className="page-hero">
        <div className="eyebrow">Соты</div>
        <h1>Поднимайся выше, пока не рвануло</h1>
        <p className="muted">Одна бомба на ряд. Выбирай ячейку, растить множитель и забирай выигрыш вовремя.</p>
      </GlassCard>

      <GlassCard className="game-panel">
        {!active ? (
          <>
            <BetInput value={bet} onChange={setBet} min={config?.roulette?.minBet || 10} balance={wallet?.balance || 0} />
            <Button onClick={start} disabled={busy || bet > (wallet?.balance || 0)}>Начать подъём</Button>
          </>
        ) : (
          <div className="honey-head">
            <div>
              <div className="muted">Текущий множитель</div>
              <div className="honey-multiplier">×{currentMultiplier.toFixed(3)}</div>
            </div>
            <div>
              <div className="muted">Следующий шаг</div>
              <div className="honey-next">×{nextMultiplier.toFixed(3)}</div>
            </div>
            <Button variant="ghost" onClick={cashout} disabled={busy}>Забрать {formatCoins(Math.floor((active.bet || bet) * currentMultiplier))}</Button>
          </div>
        )}
      </GlassCard>

      <GlassCard className="honey-board shell-panel">
        <div className="honey-board__legend muted">Выберите один из трёх шестигранников в активном ряду</div>
        <div className="honey-tower">
          {Array.from({ length: rows }, (_, rowIndex) => {
            const activeRow = active && rowIndex === active.current_row;
            const revealedRow = board.filter((cell) => cell.row === rowIndex);
            return (
              <div
                key={rowIndex}
                ref={(node) => {
                  if (node) rowRefs.current.set(rowIndex, node);
                  else rowRefs.current.delete(rowIndex);
                }}
                className={`honey-row ${activeRow ? 'is-active' : rowIndex < (active?.current_row || 0) ? 'is-cleared' : ''}`}
              >
                {Array.from({ length: cols }, (_, col) => {
                  const cell = revealedRow.find((item) => item.col === col);
                  const isActive = activeRow && !cell;
                  return (
                    <HexCell
                      key={col}
                      row={rowIndex}
                      col={col}
                      active={isActive}
                      safe={cell && !cell.bomb}
                      bomb={cell?.bomb}
                      onClick={() => isActive && reveal(col)}
                    />
                  );
                })}
              </div>
            );
          }).reverse()}
        </div>
        <AnimatePresence>
          {flash ? (
            <motion.div
              key={flash.type + String(flash.row) + String(flash.col)}
              className={`honey-flash ${flash.type}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
            >
              {flash.type === 'bomb' ? '💥' : flash.type === 'cashout' ? '🏆' : '✨'}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </GlassCard>
    </div>
  );
}

function HexCell({ active, safe, bomb, onClick }) {
  return (
    <motion.button
      whileTap={{ scale: active ? 0.96 : 1 }}
      className={`hex-cell ${active ? 'is-active' : ''} ${safe ? 'is-safe' : ''} ${bomb ? 'is-bomb' : ''}`}
      onClick={onClick}
      disabled={!active}
    >
      <span className="hex-cell__inner">{bomb ? '💣' : safe ? '🍯' : active ? '?' : '·'}</span>
    </motion.button>
  );
}
