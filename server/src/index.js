import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { walletRouter } from './routes/wallet.js';
import { gamesRouter } from './routes/games.js';
import { adminRouter } from './routes/admin.js';
import { attachRouletteWss, getCurrentRouletteSnapshot, initializeRouletteState, startRouletteEngine } from './games/roulette.js';
import { startBot } from './bot.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/config', (req, res) =>
  res.json({
    devMode: config.devMode,
    houseEdge: config.houseEdge,
    roulette: config.roulette,
    honeycomb: config.honeycomb,
  }),
);
app.use('/api/auth', authRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/games', gamesRouter);
app.use('/api/admin', adminRouter);

const webDist = path.resolve(process.cwd(), '../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(webDist, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
attachRouletteWss(wss);

server.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/ws')) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
    return;
  }
  socket.destroy();
});

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ event: 'round:snapshot', payload: getCurrentRouletteSnapshot() }));
});

console.log('========================================');
console.log(' TG Arena backend');
console.log(` port: ${config.port}`);
console.log(` dev mode: ${config.devMode ? 'on' : 'off'}`);
console.log(` bot: ${config.botToken ? 'enabled' : 'disabled'}`);
console.log('========================================');

initializeRouletteState();
startRouletteEngine();
startBot();

server.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});
