// Best-effort Redis lock for cron jobs. When Redis is down the job still runs (logged).
const crypto = require('crypto');
const { redisClient } = require('../config/redis');

// Runs fn under lock `key`. Returns { ran: false } if another holder has it.
async function withLock(key, ttlSec, fn) {
  const token = crypto.randomUUID();
  let held = false;
  if (redisClient.isReady) {
    try {
      held = (await redisClient.set(key, token, { NX: true, EX: ttlSec })) === 'OK';
      if (!held) return { ran: false };
    } catch (e) {
      console.warn(`[lock] ${key}: Redis error (${e.message}); running without lock`);
    }
  } else {
    console.warn(`[lock] ${key}: Redis unavailable; running without lock`);
  }
  try {
    return { ran: true, result: await fn() };
  } finally {
    if (held) {
      try {
        if ((await redisClient.get(key)) === token) await redisClient.del(key);
      } catch { /* expires via TTL */ }
    }
  }
}

module.exports = { withLock };
