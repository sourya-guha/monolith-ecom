const { createClient } = require('redis');
const { logDependencyError } = require('../utils/dependency-logger');

// Redis is an optional cache. Leave REDIS_URL empty to run without it.
const redisEnabled = Boolean((process.env.REDIS_URL || '').trim());
const redisUrl = redisEnabled ? process.env.REDIS_URL.trim() : 'redis://127.0.0.1:6379';
const redisHost = (() => {
  try {
    return new URL(redisUrl).host;
  } catch {
    return 'invalid REDIS_URL';
  }
})();

const client = createClient({
  url: redisUrl,
  socket: {
    tls: redisUrl.startsWith('rediss://'),
    rejectUnauthorized: false, // Required for some hosted Redis services like Upstash if they use self-signed certs
    // Back off when Redis is unreachable: 1s, 2s, 4s ... capped at 30s.
    reconnectStrategy: (retries) => Math.min(1000 * 2 ** retries, 30000),
  },
});

let lastErrorLoggedAt = 0;
let suppressedErrorCount = 0;

client.on('error', (err) => {
  const now = Date.now();
  if (now - lastErrorLoggedAt >= 30000) {
    logDependencyError('redis', 'connection', err, {
      host: redisHost,
      suppressedErrors: suppressedErrorCount,
    });
    lastErrorLoggedAt = now;
    suppressedErrorCount = 0;
  } else {
    suppressedErrorCount += 1;
  }
});

client.on('connect', () => {
  console.info(`[redis] connection established (host: ${redisHost})`);
});

client.on('ready', () => {
  console.info(`[redis] client ready (host: ${redisHost})`);
  lastErrorLoggedAt = 0;
  suppressedErrorCount = 0;
});

let lastReconnectLogAt = 0;
client.on('reconnecting', () => {
  const now = Date.now();
  if (now - lastReconnectLogAt < 60000) return; // at most one warning per minute
  lastReconnectLogAt = now;
  console.warn(`[redis] reconnecting (host: ${redisHost}); cache requests will bypass Redis`);
});

async function connectRedis() {
  if (!redisEnabled) {
    console.info('[redis] disabled (REDIS_URL not set); caching is off');
    return client;
  }
  if (!client.isOpen) {
    try {
      await client.connect();
    } catch (error) {
      logDependencyError('redis', 'startup', error, { host: redisHost });
      throw error;
    }
  }
  return client;
}

module.exports = { redisClient: client, connectRedis, redisEnabled };
