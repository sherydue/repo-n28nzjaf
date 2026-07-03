import { Router } from 'express';
import { nanoid } from 'nanoid';
import { requireAdmin, requireAuth } from '../auth.js';
import { db } from '../db.js';
import { adjustBalance } from '../wallet.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/stats', (req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) AS value FROM users').get().value;
  const totalBalance = db.prepare('SELECT COALESCE(SUM(balance), 0) AS value FROM users').get().value;
  const totalWagered = db
    .prepare("SELECT COALESCE(SUM(ABS(amount)), 0) AS value FROM transactions WHERE type IN ('roulette_bet', 'dice_bet', 'honeycomb_bet')")
    .get().value;
  const promoCount = db.prepare('SELECT COUNT(*) AS value FROM promo_codes').get().value;
  const activeHoneycombGames = db.prepare("SELECT COUNT(*) AS value FROM honeycomb_games WHERE status = 'active'").get().value;
  const activeRouletteRounds = db.prepare("SELECT COUNT(*) AS value FROM roulette_rounds WHERE status IN ('betting', 'spinning')").get().value;
  const activeGames = activeHoneycombGames + activeRouletteRounds;
  const recentSignups = db.prepare('SELECT id, username, first_name, balance, created_at FROM users ORDER BY id DESC LIMIT 10').all();
  return res.json({ totalUsers, totalBalance, totalWagered, promoCount, activeGames, recentSignups });
});

adminRouter.get('/promos', (req, res) => {
  const promos = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
  return res.json(promos);
});

adminRouter.post('/promos', (req, res) => {
  const amount = Number(req.body?.amount);
  const maxUses = Number(req.body?.max_uses ?? 0);
  const code = String(req.body?.code || nanoid(10)).trim();
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'invalid amount' });
  }
  const result = db
    .prepare('INSERT INTO promo_codes (code, amount, max_uses, created_by) VALUES (?, ?, ?, ?)')
    .run(code, amount, maxUses, req.user.id);
  return res.json(db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(result.lastInsertRowid));
});

adminRouter.patch('/promos/:id', (req, res) => {
  const promo = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(Number(req.params.id));
  if (!promo) {
    return res.status(404).json({ error: 'not found' });
  }
  const next = promo.is_active ? 0 : 1;
  db.prepare('UPDATE promo_codes SET is_active = ? WHERE id = ?').run(next, promo.id);
  return res.json(db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(promo.id));
});

adminRouter.delete('/promos/:id', (req, res) => {
  db.prepare('DELETE FROM promo_codes WHERE id = ?').run(Number(req.params.id));
  return res.json({ ok: true });
});

adminRouter.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.first_name, u.photo_url, u.balance, u.is_admin, u.created_at, u.updated_at,
              COALESCE(gs.games_count, 0) AS games_count,
              COALESCE(tx.last_seen, u.updated_at) AS last_seen
       FROM users u
       LEFT JOIN (
         SELECT user_id, COUNT(*) AS games_count FROM (
           SELECT user_id FROM roulette_bets
           UNION ALL SELECT user_id FROM dice_games
           UNION ALL SELECT user_id FROM honeycomb_games
         ) GROUP BY user_id
       ) gs ON gs.user_id = u.id
       LEFT JOIN (
         SELECT user_id, MAX(created_at) AS last_seen FROM transactions GROUP BY user_id
       ) tx ON tx.user_id = u.id
       WHERE (? = '' OR CAST(u.id AS TEXT) LIKE ? OR u.username LIKE ? OR u.first_name LIKE ?)
       ORDER BY u.id DESC
       LIMIT 200`,
    )
    .all(q, `%${q}%`, `%${q}%`, `%${q}%`);
  return res.json(rows);
});

adminRouter.post('/users/:id/adjust', (req, res) => {
  try {
    const amount = Number(req.body?.amount);
    const reason = String(req.body?.reason || '');
    if (!Number.isInteger(amount) || amount === 0) {
      return res.status(400).json({ error: 'invalid amount' });
    }
    const balance = adjustBalance({ userId: Number(req.params.id), amount, reason });
    return res.json({ balance });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'adjust failed' });
  }
});

adminRouter.get('/transactions', (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const rows = db
    .prepare(
      `SELECT t.*, u.username, u.first_name
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       ORDER BY t.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(limit, offset);
  return res.json({ rows, offset, limit });
});
