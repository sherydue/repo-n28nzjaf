import crypto from 'node:crypto';
import { config } from '../config.js';
import { db } from '../db.js';

const makeBombs = (rows, cols, seed) => {
  const bombs = [];
  const hash = crypto.createHash('sha256').update(seed).digest();
  for (let row = 0; row < rows; row += 1) {
    const chunk = hash.readUInt32BE((row * 4) % hash.length);
    bombs.push(chunk % cols);
  }
  return bombs;
};

const multiplierStep = (cols) => (cols / (cols - 1)) * (1 - config.houseEdge);

const getActiveGame = (userId) =>
  db.prepare('SELECT * FROM honeycomb_games WHERE user_id = ? AND status = \'active\' ORDER BY id DESC LIMIT 1').get(userId);

export const getHoneycombActiveGame = (userId) => getActiveGame(userId);

export const startHoneycombGame = ({ userId, bet }) => {
  if (!Number.isInteger(bet) || bet <= 0) {
    throw new Error('INVALID_BET');
  }

  return db.transaction(() => {
    const existing = getActiveGame(userId);
    if (existing) {
      throw new Error('ACTIVE_GAME_EXISTS');
    }

    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }
    if (user.balance < bet) {
      throw new Error('INSUFFICIENT_BALANCE');
    }

    const nextBalance = user.balance - bet;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      'honeycomb_bet',
      -bet,
      nextBalance,
      JSON.stringify({ rows: config.honeycomb.rows, cols: config.honeycomb.cols }),
    );

    const serverSeed = crypto.randomBytes(32).toString('hex');
    const bombs = makeBombs(config.honeycomb.rows, config.honeycomb.cols, serverSeed);
    const result = db
      .prepare(
        `INSERT INTO honeycomb_games (user_id, bet, status, rows_total, cols, bombs, current_row, revealed, multiplier, payout, server_seed)
         VALUES (?, ?, 'active', ?, ?, ?, 0, ?, 1, 0, ?)`,
      )
      .run(userId, bet, config.honeycomb.rows, config.honeycomb.cols, JSON.stringify(bombs), JSON.stringify([]), serverSeed);

    return {
      gameId: result.lastInsertRowid,
      rows: config.honeycomb.rows,
      cols: config.honeycomb.cols,
      currentRow: 0,
      multiplier: 1,
    };
  })();
};

const getBombs = (game) => JSON.parse(game.bombs);

export const revealHoneycombCell = ({ userId, gameId, col }) =>
  db.transaction(() => {
    const game = db.prepare('SELECT * FROM honeycomb_games WHERE id = ? AND user_id = ?').get(gameId, userId);
    if (!game || game.status !== 'active') {
      throw new Error('GAME_NOT_FOUND');
    }

    const bombs = getBombs(game);
    const bombCol = bombs[game.current_row];
    const revealed = JSON.parse(game.revealed);

    if (col === bombCol) {
      db.prepare(
        'UPDATE honeycomb_games SET status = ?, ended_at = ?, revealed = ? WHERE id = ?',
      ).run('lost', new Date().toISOString(), JSON.stringify([...revealed, { row: game.current_row, col, bomb: true }]), gameId);
      return {
        safe: false,
        bombCol,
        fullBombs: bombs,
        payout: 0,
      };
    }

    const nextRow = game.current_row + 1;
    const nextMultiplier = Number((game.multiplier * multiplierStep(game.cols)).toFixed(6));
    const nextRevealed = [...revealed, { row: game.current_row, col, bomb: false }];

    if (nextRow >= game.rows_total) {
      const payout = Math.floor(game.bet * nextMultiplier);
      if (payout > 0) {
        const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
        const nextBalance = user.balance + payout;
        db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
        db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
          userId,
          'honeycomb_win',
          payout,
          nextBalance,
          JSON.stringify({ gameId, multiplier: nextMultiplier, autoCashout: true }),
        );
      }
      db.prepare(
        'UPDATE honeycomb_games SET status = ?, current_row = ?, revealed = ?, multiplier = ?, payout = ?, ended_at = ? WHERE id = ?',
      ).run('cashed', nextRow, JSON.stringify(nextRevealed), nextMultiplier, payout, new Date().toISOString(), gameId);
      return {
        safe: true,
        multiplier: nextMultiplier,
        nextRow,
        payout,
        finished: true,
        fullBombs: bombs,
      };
    }

    db.prepare('UPDATE honeycomb_games SET current_row = ?, revealed = ?, multiplier = ? WHERE id = ?').run(
      nextRow,
      JSON.stringify(nextRevealed),
      nextMultiplier,
      gameId,
    );

    return {
      safe: true,
      multiplier: nextMultiplier,
      nextRow,
    };
  })();

export const cashoutHoneycombGame = ({ userId, gameId }) =>
  db.transaction(() => {
    const game = db.prepare('SELECT * FROM honeycomb_games WHERE id = ? AND user_id = ?').get(gameId, userId);
    if (!game || game.status !== 'active') {
      throw new Error('GAME_NOT_FOUND');
    }

    const payout = Math.floor(game.bet * game.multiplier);
    if (payout > 0) {
      const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
      const nextBalance = user.balance + payout;
      db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
      db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
        userId,
        'honeycomb_win',
        payout,
        nextBalance,
        JSON.stringify({ gameId, multiplier: game.multiplier, cashout: true }),
      );
    }

    db.prepare('UPDATE honeycomb_games SET status = ?, payout = ?, ended_at = ? WHERE id = ?').run(
      'cashed',
      payout,
      new Date().toISOString(),
      gameId,
    );

    return {
      payout,
      multiplier: game.multiplier,
      fullBombs: getBombs(game),
    };
  })();
