import 'dotenv/config';

const parseCsvIds = (value) =>
  String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => Number.parseInt(item, 10))
    .filter(Number.isFinite);

const num = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  port: num(process.env.PORT, 8080),
  jwtSecret: process.env.JWT_SECRET || 'change_me',
  botToken: process.env.BOT_TOKEN || '',
  webappUrl: process.env.WEBAPP_URL || 'http://localhost:8080',
  adminTelegramIds: new Set(parseCsvIds(process.env.ADMIN_TELEGRAM_IDS)),
  devMode: String(process.env.DEV_MODE ?? '0') === '1',
  houseEdge: Number.isFinite(Number(process.env.HOUSE_EDGE)) ? Number(process.env.HOUSE_EDGE) : 0.05,
  roulette: {
    bettingMs: num(process.env.ROULETTE_BETTING_MS, 45_000),
    spinMs: num(process.env.ROULETTE_SPIN_MS, 8_000),
    endedMs: num(process.env.ROULETTE_ENDED_MS, 7_000),
    minBet: num(process.env.ROULETTE_MIN_BET, 10),
  },
  honeycomb: {
    rows: num(process.env.HONEYCOMB_ROWS, 9),
    cols: num(process.env.HONEYCOMB_COLS, 3),
  },
};
