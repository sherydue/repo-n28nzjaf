# tg-arena

Telegram Mini App gaming platform backend and project scaffold.

## Layout

- `server/` — Node.js 20 backend, auth, wallet, games, admin API, bot, and WebSocket game loop.
- `web/` — Vite + React scaffold for the future Mini App frontend.

## Development

1. Copy `.env.example` to `.env` and adjust values.
2. Install dependencies in `server/` and `web/`.
3. Start the backend with `npm run dev` inside `server/`.

## Backend notes

- Telegram login is verified against `initData` on `/api/auth/telegram`.
- `DEV_MODE=1` enables `/api/auth/dev` for browser-only local testing.
- Promo codes are the only balance top-up mechanism.
- Roulette, Dice, and Honeycomb all share the same wallet balance.
