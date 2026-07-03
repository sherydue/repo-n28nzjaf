import { Router } from 'express';
import { config } from '../config.js';
import { authenticateDevUser, authenticateTelegramInitData } from '../auth.js';

export const authRouter = Router();

authRouter.post('/telegram', (req, res) => {
  try {
    const { initData } = req.body || {};
    if (!initData) {
      return res.status(400).json({ error: 'initData required' });
    }
    const result = authenticateTelegramInitData(initData);
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'auth failed' });
  }
});

if (config.devMode) {
  authRouter.post('/dev', (req, res) => {
    try {
      const result = authenticateDevUser(req.body || {});
      return res.json(result);
    } catch (error) {
      return res.status(400).json({ error: error.message || 'auth failed' });
    }
  });
}
