import crypto from 'node:crypto';
import { config } from '../config.js';
import { db, getLatestActiveRouletteRound, getRouletteParticipants, getUserById } from '../db.js';

let wss = null;
let currentRound = null;
let bettingTimer = null;
let spinTimer = null;
let endedTimer = null;

const emit = (event, payload) => {
  if (!wss) return;
  const message = JSON.stringify({ event, payload });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
};

const clearTimers = () => {
  if (bettingTimer) clearTimeout(bettingTimer);
  if (spinTimer) clearTimeout(spinTimer);
  if (endedTimer) clearTimeout(endedTimer);
  bettingTimer = null;
  spinTimer = null;
  endedTimer = null;
};

const roundTimes = (startedAt) => {
  const startedMs = new Date(startedAt).getTime();
  const bettingEndsAt = new Date(startedMs + config.roulette.bettingMs).toISOString();
  const spinEndsAt = new Date(startedMs + config.roulette.bettingMs + config.roulette.spinMs).toISOString();
  const endedEndsAt = new Date(startedMs + config.roulette.bettingMs + config.roulette.spinMs + config.roulette.endedMs).toISOString();
  return { bettingEndsAt, spinEndsAt, endedEndsAt };
};

const getRound = (roundId) => db.prepare('SELECT * FROM roulette_rounds WHERE id = ?').get(roundId);

const decorateRound = (round) => {
  if (!round) return null;
  const times = roundTimes(round.started_at);
  const phaseEndsAt =
    round.phaseEndsAt ||
    (round.status === 'betting'
      ? times.bettingEndsAt
      : round.status === 'spinning'
        ? times.spinEndsAt
        : times.endedEndsAt);
  return { ...round, phaseEndsAt };
};

const buildSnapshot = (round) => {
  if (!round) return null;
  const participants = getRouletteParticipants(round.id);
  const totalPot = round.total_pot ?? participants.reduce((sum, item) => sum + item.amount, 0);
  const winnerUser = round.winner_user_id ? getUserById(round.winner_user_id) : null;
  return {
    id: round.id,
    status: round.status,
    phase: round.status,
    server_seed_hash: round.server_seed_hash,
    started_at: round.started_at,
    ended_at: round.ended_at,
    winner_user_id: round.winner_user_id,
    winner_user: winnerUser
      ? {
          id: winnerUser.id,
          first_name: winnerUser.first_name,
          username: winnerUser.username,
          photo_url: winnerUser.photo_url,
        }
      : null,
    winning_ticket: round.winning_ticket,
    cancelled: round.status === 'ended' && round.winner_user_id == null,
    total_pot: totalPot,
    endsAt: round.phaseEndsAt,
    participants: participants.map((participant) => ({
      user: {
        id: participant.user_id,
        username: participant.username,
        first_name: participant.first_name,
        photo_url: participant.photo_url,
      },
      amount: participant.amount,
    })),
  };
};

const buildStrip = (participants) =>
  participants.flatMap((participant) =>
    Array.from({ length: participant.amount }, () => ({
      user: {
        id: participant.user_id,
        first_name: participant.first_name,
        username: participant.username,
        photo_url: participant.photo_url,
      },
    })),
  );

const chooseWinningTicket = (serverSeed, roundId, totalTickets) => {
  const digest = crypto.createHmac('sha256', serverSeed).update(`${roundId}:${totalTickets}`).digest();
  const value = digest.readUInt32BE(0);
  return (value % totalTickets) + 1;
};

const pickWinner = (participants, winningTicket) => {
  let cumulative = 0;
  for (const participant of participants) {
    cumulative += participant.amount;
    if (winningTicket <= cumulative) {
      return participant;
    }
  }
  return participants[participants.length - 1];
};

const scheduleEndOfBetting = (remainingMs) => {
  clearTimeout(bettingTimer);
  bettingTimer = setTimeout(endBettingPhase, Math.max(0, remainingMs));
};

const scheduleEndOfSpin = (remainingMs) => {
  clearTimeout(spinTimer);
  spinTimer = setTimeout(endSpinPhase, Math.max(0, remainingMs));
};

const scheduleEndOfEnded = (remainingMs) => {
  clearTimeout(endedTimer);
  endedTimer = setTimeout(startNextRound, Math.max(0, remainingMs));
};

const scheduleTicking = () => {
  if (!currentRound) return;
  const now = Date.now();
  const remaining = new Date(currentRound.phaseEndsAt).getTime() - now;
  if (currentRound.status === 'betting') {
    if (remaining <= 0) return endBettingPhase();
    scheduleEndOfBetting(remaining);
  } else if (currentRound.status === 'spinning') {
    if (remaining <= 0) return endSpinPhase();
    scheduleEndOfSpin(remaining);
  } else if (currentRound.status === 'ended') {
    if (remaining <= 0) return startNextRound();
    scheduleEndOfEnded(remaining);
  }
};

const createRound = () => {
  const serverSeed = crypto.randomBytes(32).toString('hex');
  const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
  const startedAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO roulette_rounds (status, server_seed, server_seed_hash, total_pot, started_at)
       VALUES ('betting', ?, ?, 0, ?)`
    )
    .run(serverSeed, serverSeedHash, startedAt);

  currentRound = decorateRound(getRound(result.lastInsertRowid));
  currentRound.phaseEndsAt = new Date(Date.now() + config.roulette.bettingMs).toISOString();
  emit('round:new', buildSnapshot(currentRound));
  scheduleTicking();
  return currentRound;
};

const loadOrCreateRound = () => {
  const active = getLatestActiveRouletteRound();
  if (active) {
    currentRound = decorateRound(getRound(active.id));
    scheduleTicking();
    return currentRound;
  }
  return createRound();
};

const creditInTx = (userId, amount, type, meta) => {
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
};

const debitInTx = (userId, amount, type, meta) => {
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
};

const refundAll = (roundId) =>
  db.transaction(() => {
    const participants = getRouletteParticipants(roundId);
    for (const participant of participants) {
      creditInTx(participant.user_id, participant.amount, 'roulette_refund', { roundId });
    }
    db.prepare('UPDATE roulette_rounds SET status = ?, total_pot = ?, ended_at = ?, winner_user_id = NULL, winning_ticket = NULL WHERE id = ?').run(
      'ended',
      0,
      new Date().toISOString(),
      roundId,
    );
  })();

const payoutWinner = (roundId, winnerUserId, payout, meta) =>
  db.transaction(() => {
    if (payout > 0) {
      creditInTx(winnerUserId, payout, 'roulette_win', meta);
    }
    db.prepare('UPDATE roulette_rounds SET status = ?, total_pot = ?, winner_user_id = ?, winning_ticket = ? WHERE id = ?').run(
      'spinning',
      meta.totalPot,
      winnerUserId,
      meta.winningTicket,
      roundId,
    );
  })();

const finishSpin = (roundId) =>
  db.transaction(() => {
    db.prepare('UPDATE roulette_rounds SET status = ?, ended_at = ? WHERE id = ?').run('ended', new Date().toISOString(), roundId);
  })();

const endBettingPhase = () => {
  if (!currentRound) return;
  const round = getRound(currentRound.id);
  if (!round || round.status !== 'betting') return;

  const participants = getRouletteParticipants(round.id);
  const totalPot = participants.reduce((sum, participant) => sum + participant.amount, 0);

  if (participants.length <= 1) {
    refundAll(round.id);
    currentRound = decorateRound(getRound(round.id));
    currentRound.total_pot = 0;
    currentRound.phaseEndsAt = new Date(Date.now() + config.roulette.endedMs).toISOString();
    emit('round:ended', {
      id: currentRound.id,
      cancelled: true,
      hash: currentRound.server_seed_hash,
      server_seed: currentRound.server_seed,
    });
    return scheduleTicking();
  }

  const winningTicket = chooseWinningTicket(round.server_seed, round.id, totalPot);
  const winner = pickWinner(participants, winningTicket);
  const payout = Math.floor(totalPot * (1 - config.houseEdge));
  payoutWinner(round.id, winner.user_id, payout, { roundId: round.id, winningTicket, totalPot });

  currentRound = decorateRound(getRound(round.id));
  currentRound.total_pot = totalPot;
  currentRound.phaseEndsAt = new Date(Date.now() + config.roulette.spinMs).toISOString();
  emit('round:spin', {
    id: currentRound.id,
    winner_user: {
      id: winner.user_id,
      first_name: winner.first_name,
      username: winner.username,
      photo_url: winner.photo_url,
    },
    winning_ticket: winningTicket,
    strip: buildStrip(participants),
    server_seed: currentRound.server_seed,
    hash: currentRound.server_seed_hash,
    total_pot: totalPot,
    payout,
  });
  return scheduleTicking();
};

const endSpinPhase = () => {
  if (!currentRound) return;
  const round = getRound(currentRound.id);
  if (!round || round.status !== 'spinning') return;
  finishSpin(round.id);
  currentRound = decorateRound(getRound(round.id));
  currentRound.phaseEndsAt = new Date(Date.now() + config.roulette.endedMs).toISOString();
  emit('round:ended', {
    id: currentRound.id,
    hash: currentRound.server_seed_hash,
    server_seed: currentRound.server_seed,
  });
  return scheduleTicking();
};

const startNextRound = () => {
  clearTimers();
  currentRound = null;
  createRound();
};

export const attachRouletteWss = (server) => {
  wss = server;
};

export const getCurrentRouletteSnapshot = () => buildSnapshot(currentRound || loadOrCreateRound());

export const getRouletteHistory = (limit = 20) =>
  db
    .prepare(
      `SELECT rr.*, u.first_name AS winner_first_name, u.username AS winner_username, u.photo_url AS winner_photo_url
       FROM roulette_rounds rr
       LEFT JOIN users u ON u.id = rr.winner_user_id
       ORDER BY rr.id DESC
       LIMIT ?`,
    )
    .all(limit)
    .map((round) => ({
      id: round.id,
      status: round.status,
      total_pot: round.total_pot,
      winner_user: round.winner_user_id
        ? {
            id: round.winner_user_id,
            first_name: round.winner_first_name,
            username: round.winner_username,
            photo_url: round.winner_photo_url,
          }
        : null,
      winning_ticket: round.winning_ticket,
      hash: round.server_seed_hash,
      server_seed: round.status === 'ended' ? round.server_seed : null,
      started_at: round.started_at,
      ended_at: round.ended_at,
    }));

export const joinRouletteRound = ({ userId, amount }) => {
  if (!Number.isInteger(amount) || amount < config.roulette.minBet) {
    throw new Error('INVALID_BET');
  }
  const round = currentRound || loadOrCreateRound();
  if (round.status !== 'betting') {
    throw new Error('BETTING_CLOSED');
  }

  const snapshot = db.transaction(() => {
    const liveRound = getRound(round.id);
    if (!liveRound || liveRound.status !== 'betting') {
      throw new Error('BETTING_CLOSED');
    }

    debitInTx(userId, amount, 'roulette_bet', { roundId: round.id });
    const existing = db.prepare('SELECT amount FROM roulette_bets WHERE round_id = ? AND user_id = ?').get(round.id, userId);
    if (existing) {
      db.prepare('UPDATE roulette_bets SET amount = amount + ? WHERE round_id = ? AND user_id = ?').run(amount, round.id, userId);
    } else {
      db.prepare('INSERT INTO roulette_bets (round_id, user_id, amount) VALUES (?, ?, ?)').run(round.id, userId, amount);
    }

    const participants = getRouletteParticipants(round.id);
    const totalPot = participants.reduce((sum, participant) => sum + participant.amount, 0);
    db.prepare('UPDATE roulette_rounds SET total_pot = ? WHERE id = ?').run(totalPot, round.id);
    currentRound = decorateRound(getRound(round.id));
    currentRound.total_pot = totalPot;
    return buildSnapshot(currentRound);
  })();

  emit('round:update', snapshot);
  return snapshot;
};

export const startRouletteEngine = () => {
  if (!currentRound) {
    loadOrCreateRound();
  }
  return {
    getCurrent: () => getCurrentRouletteSnapshot(),
    join: joinRouletteRound,
    history: getRouletteHistory,
  };
};

export const initializeRouletteState = () => {
  currentRound = loadOrCreateRound();
  return buildSnapshot(currentRound);
};
