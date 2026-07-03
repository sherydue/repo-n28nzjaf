import crypto from 'node:crypto';
import { config } from '../config.js';
import { db } from '../db.js';

const rollDie = () => crypto.randomInt(1, 7);

export const playDice = ({ userId, bet, prediction }) => {
  const normalizedPrediction = String(prediction).toLowerCase();
  if (!['under', 'over', 'seven'].includes(normalizedPrediction)) {
    throw new Error('INVALID_PREDICTION');
  }
  if (!Number.isInteger(bet) || bet <= 0) {
    throw new Error('INVALID_BET');
  }

  const result = db.transaction(() => {
    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }
    if (user.balance < bet) {
      throw new Error('INSUFFICIENT_BALANCE');
    }

    let balanceAfter = user.balance - bet;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(balanceAfter, userId);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      'dice_bet',
      -bet,
      balanceAfter,
      JSON.stringify({ prediction: normalizedPrediction }),
    );

    const die1 = rollDie();
    const die2 = rollDie();
    const sum = die1 + die2;
    const win =
      (normalizedPrediction === 'under' && sum < 7) ||
      (normalizedPrediction === 'over' && sum > 7) ||
      (normalizedPrediction === 'seven' && sum === 7);

    const baseMultiplier = normalizedPrediction === 'seven' ? 36 / 6 : 36 / 15;
    const multiplier = baseMultiplier * (1 - config.houseEdge);
    const payout = win ? Math.floor(bet * multiplier) : 0;

    if (payout > 0) {
      balanceAfter += payout;
      db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(balanceAfter, userId);
      db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
        userId,
        'dice_win',
        payout,
        balanceAfter,
        JSON.stringify({ prediction: normalizedPrediction, sum, multiplier }),
      );
    }

    db.prepare(
      `INSERT INTO dice_games (user_id, bet, prediction, die1, die2, sum, win, payout, multiplier)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(userId, bet, normalizedPrediction, die1, die2, sum, win ? 1 : 0, payout, multiplier);

    return {
      die1,
      die2,
      sum,
      win,
      payout,
      multiplier,
      balance: balanceAfter,
    };
  })();

  return result;
};
