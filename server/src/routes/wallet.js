import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { redeemPromoCode } from '../wallet.js';
import { getBalanceAndTransactions } from '../wallet.js';

export const walletRouter = Router();

walletRouter.get('/', requireAuth, (req, res) => {
  const snapshot = getBalanceAndTransactions(req.user.id);
  return res.json(snapshot);
});

walletRouter.post('/redeem', requireAuth, (req, res) => {
  try {
    const { code } = req.body || {};
    if (!code) {
      return res.status(400).json({ error: 'code required' });
    }
    const result = redeemPromoCode({ userId: req.user.id, code });
    return res.json({ balance: result.balance, amount: result.amount });
  } catch (error) {
    const map = {
      INVALID_CODE: 'invalid code',
      EXHAUSTED: 'promo exhausted',
      ALREADY_USED: 'already used',
      USER_NOT_FOUND: 'user not found',
    };
    return res.status(400).json({ error: map[error.message] || error.message || 'redeem failed' });
  }
});
