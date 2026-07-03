import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { joinRouletteRound, getCurrentRouletteSnapshot, getRouletteHistory } from '../games/roulette.js';
import { playDice } from '../games/dice.js';
import { cashoutHoneycombGame, getHoneycombActiveGame, revealHoneycombCell, startHoneycombGame } from '../games/honeycomb.js';

export const gamesRouter = Router();

const handleError = (res, error) => {
  const map = {
    INVALID_BET: 'invalid bet',
    INVALID_PREDICTION: 'invalid prediction',
    INSUFFICIENT_BALANCE: 'insufficient balance',
    BETTING_CLOSED: 'betting closed',
    ACTIVE_GAME_EXISTS: 'active game exists',
    GAME_NOT_FOUND: 'game not found',
  };
  return res.status(400).json({ error: map[error.message] || error.message || 'request failed' });
};

gamesRouter.get('/roulette/current', (req, res) => res.json(getCurrentRouletteSnapshot()));
gamesRouter.get('/roulette/history', (req, res) => res.json(getRouletteHistory()));

gamesRouter.post('/roulette/join', requireAuth, (req, res) => {
  try {
    const { amount } = req.body || {};
    const snapshot = joinRouletteRound({ userId: req.user.id, amount: Number(amount) });
    return res.json(snapshot);
  } catch (error) {
    return handleError(res, error);
  }
});

gamesRouter.post('/dice/play', requireAuth, (req, res) => {
  try {
    const result = playDice({ userId: req.user.id, bet: Number(req.body?.bet), prediction: req.body?.prediction });
    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
});

gamesRouter.post('/honeycomb/start', requireAuth, (req, res) => {
  try {
    const result = startHoneycombGame({ userId: req.user.id, bet: Number(req.body?.bet) });
    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
});

gamesRouter.post('/honeycomb/reveal', requireAuth, (req, res) => {
  try {
    const result = revealHoneycombCell({ userId: req.user.id, gameId: Number(req.body?.gameId), col: Number(req.body?.col) });
    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
});

gamesRouter.post('/honeycomb/cashout', requireAuth, (req, res) => {
  try {
    const result = cashoutHoneycombGame({ userId: req.user.id, gameId: Number(req.body?.gameId) });
    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
});

gamesRouter.get('/honeycomb/active', requireAuth, (req, res) => {
  const game = getHoneycombActiveGame(req.user.id);
  if (!game) {
    return res.json({ game: null });
  }
  return res.json({
    game: {
      gameId: game.id,
      bet: game.bet,
      rows_total: game.rows_total,
      cols: game.cols,
      current_row: game.current_row,
      multiplier: game.multiplier,
      revealed: JSON.parse(game.revealed || '[]'),
    },
  });
});
