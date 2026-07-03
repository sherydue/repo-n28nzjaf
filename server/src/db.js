import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
const dbPath = path.join(dataDir, 'arena.db');

fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  photo_url TEXT,
  balance INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL,
  max_uses INTEGER NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  promo_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  redeemed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(promo_id, user_id),
  FOREIGN KEY (promo_id) REFERENCES promo_codes(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roulette_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT NOT NULL,
  server_seed TEXT NOT NULL,
  server_seed_hash TEXT NOT NULL,
  winner_user_id INTEGER,
  winning_ticket INTEGER,
  total_pot INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS roulette_bets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(round_id, user_id),
  FOREIGN KEY (round_id) REFERENCES roulette_rounds(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dice_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  bet INTEGER NOT NULL,
  prediction TEXT NOT NULL,
  die1 INTEGER,
  die2 INTEGER,
  sum INTEGER,
  win INTEGER NOT NULL DEFAULT 0,
  payout INTEGER NOT NULL DEFAULT 0,
  multiplier REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS honeycomb_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  bet INTEGER NOT NULL,
  status TEXT NOT NULL,
  rows_total INTEGER NOT NULL,
  cols INTEGER NOT NULL,
  bombs TEXT NOT NULL,
  current_row INTEGER NOT NULL DEFAULT 0,
  revealed TEXT NOT NULL,
  multiplier REAL NOT NULL DEFAULT 1,
  payout INTEGER NOT NULL DEFAULT 0,
  server_seed TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id_created_at ON transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_roulette_rounds_status_started_at ON roulette_rounds(status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_roulette_bets_round_id ON roulette_bets(round_id);
CREATE INDEX IF NOT EXISTS idx_honeycomb_games_user_status ON honeycomb_games(user_id, status);
`);

export const tx = db.transaction((fn) => fn());

export const nowIso = () => new Date().toISOString();

export const prepare = (sql) => db.prepare(sql);

export const getLatestActiveRouletteRound = () =>
  db.prepare('SELECT * FROM roulette_rounds WHERE status IN (\'betting\', \'spinning\') ORDER BY id DESC LIMIT 1').get();

export const getRouletteRoundById = (id) =>
  db.prepare('SELECT * FROM roulette_rounds WHERE id = ?').get(id);

export const getRouletteParticipants = (roundId) =>
  db
    .prepare(
      `SELECT rb.user_id, rb.amount, u.username, u.first_name, u.photo_url
       FROM roulette_bets rb
       JOIN users u ON u.id = rb.user_id
       WHERE rb.round_id = ?
       ORDER BY rb.id ASC`,
    )
    .all(roundId);

export const getUserById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

export const upsertUser = ({ id, username = null, first_name = null, photo_url = null, is_admin = 0 }) => {
  db.prepare(
    `INSERT INTO users (id, username, first_name, photo_url, is_admin, created_at, updated_at)
     VALUES (@id, @username, @first_name, @photo_url, @is_admin, datetime('now'), datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       username = excluded.username,
       first_name = excluded.first_name,
       photo_url = excluded.photo_url,
       is_admin = MAX(users.is_admin, excluded.is_admin),
       updated_at = datetime('now')`,
  ).run({ id, username, first_name, photo_url, is_admin });
  return getUserById(id);
};

export const listRecentTransactions = (userId, limit = 20) =>
  db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, limit);
