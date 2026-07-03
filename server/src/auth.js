import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db, getUserById, upsertUser } from './db.js';

const sixtyMinutes = 60 * 60;
const twentyFourHours = 24 * 60 * 60;

const parseInitData = (initData) => {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  const authDate = Number.parseInt(params.get('auth_date') || '0', 10);
  params.delete('hash');

  const entries = [...params.entries()]
    .map(([key, value]) => [key, value])
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`);

  const dataCheckString = entries.join('\n');
  return { hash, authDate, dataCheckString, params };
};

export const validateTelegramInitData = (initData) => {
  if (!config.botToken) {
    throw new Error('BOT_TOKEN_REQUIRED');
  }

  const { hash, authDate, dataCheckString } = parseInitData(initData);
  if (!hash || !authDate) {
    throw new Error('INVALID_INIT_DATA');
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - authDate) > twentyFourHours) {
    throw new Error('INIT_DATA_EXPIRED');
  }

  const secret = crypto.createHmac('sha256', config.botToken).update('WebAppData').digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  const hashBuffer = Buffer.from(hash, 'hex');

  if (expectedBuffer.length !== hashBuffer.length || !crypto.timingSafeEqual(expectedBuffer, hashBuffer)) {
    throw new Error('INVALID_HASH');
  }

  const userJson = new URLSearchParams(initData).get('user');
  if (!userJson) {
    throw new Error('INVALID_USER');
  }

  return JSON.parse(userJson);
};

export const issueToken = (user) =>
  jwt.sign(
    {
      sub: String(user.id),
      username: user.username ?? null,
      first_name: user.first_name ?? null,
      is_admin: Boolean(user.is_admin),
    },
    config.jwtSecret,
    { expiresIn: '30d' },
  );

export const authenticateUser = (payload) => {
  const adminFromConfig = config.adminTelegramIds.has(Number(payload.id));
  const user = upsertUser({
    id: Number(payload.id),
    username: payload.username ?? null,
    first_name: payload.first_name ?? null,
    photo_url: payload.photo_url ?? null,
    is_admin: adminFromConfig ? 1 : 0,
  });
  return user;
};

export const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    const userId = Number(decoded.sub);
    const user = getUserById(userId);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'unauthorized' });
  }
};

export const requireAdmin = (req, res, next) => {
  if (!req.user?.is_admin) {
    return res.status(403).json({ error: 'forbidden' });
  }
  return next();
};

export const authenticateTelegramInitData = (initData) => {
  const payload = validateTelegramInitData(initData);
  const user = authenticateUser(payload);
  return { token: issueToken(user), user };
};

export const authenticateDevUser = ({ id, first_name, username, photo_url, is_admin } = {}) => {
  const resolvedId = Number.isFinite(Number(id)) ? Number(id) : 1;
  const userCount = db.prepare('SELECT COUNT(*) AS value FROM users').get().value;
  const firstUser = userCount === 0;
  const user = upsertUser({
    id: resolvedId,
    username: username ?? `dev${resolvedId}`,
    first_name: first_name ?? `Dev ${resolvedId}`,
    photo_url: photo_url ?? null,
    is_admin: is_admin ? 1 : Number(resolvedId === 1 || firstUser),
  });
  return { token: issueToken(user), user };
};
