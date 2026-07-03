import { db } from './db.js';

const transaction = db.transaction((handler) => handler());

export const getBalanceAndTransactions = (userId, limit = 20) => {
  const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
  const transactions = db
    .prepare('SELECT id, type, amount, balance_after, meta, created_at FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, limit);
  return {
    balance: user?.balance ?? 0,
    transactions,
  };
};

export const creditBalance = ({ userId, amount, type, meta = {} }) =>
  transaction(() => {
    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    const nextBalance = user.balance + amount;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      type,
      amount,
      nextBalance,
      JSON.stringify(meta),
    );
    return nextBalance;
  });

export const debitBalance = ({ userId, amount, type, meta = {} }) =>
  transaction(() => {
    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }
    if (user.balance < amount) {
      throw new Error('INSUFFICIENT_BALANCE');
    }

    const nextBalance = user.balance - amount;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      type,
      -amount,
      nextBalance,
      JSON.stringify(meta),
    );
    return nextBalance;
  });

export const redeemPromoCode = ({ userId, code }) =>
  transaction(() => {
    const promo = db
      .prepare('SELECT * FROM promo_codes WHERE code = ? COLLATE NOCASE')
      .get(String(code).trim());

    if (!promo || !promo.is_active) {
      throw new Error('INVALID_CODE');
    }
    if (promo.max_uses > 0 && promo.uses >= promo.max_uses) {
      throw new Error('EXHAUSTED');
    }

    const already = db
      .prepare('SELECT 1 FROM promo_redemptions WHERE promo_id = ? AND user_id = ?')
      .get(promo.id, userId);
    if (already) {
      throw new Error('ALREADY_USED');
    }

    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    const nextBalance = user.balance + promo.amount;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
    db.prepare('UPDATE promo_codes SET uses = uses + 1 WHERE id = ?').run(promo.id);
    db.prepare('INSERT INTO promo_redemptions (promo_id, user_id, amount) VALUES (?, ?, ?)').run(promo.id, userId, promo.amount);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      'promo',
      promo.amount,
      nextBalance,
      JSON.stringify({ promoCode: promo.code, promoId: promo.id }),
    );

    return { amount: promo.amount, balance: nextBalance, promo };
  });

export const adjustBalance = ({ userId, amount, reason = '' }) =>
  transaction(() => {
    const user = db.prepare('SELECT id, balance FROM users WHERE id = ?').get(userId);
    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }
    const nextBalance = user.balance + amount;
    db.prepare('UPDATE users SET balance = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextBalance, userId);
    db.prepare('INSERT INTO transactions (user_id, type, amount, balance_after, meta) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      'admin_adjust',
      amount,
      nextBalance,
      JSON.stringify({ reason }),
    );
    return nextBalance;
  });
