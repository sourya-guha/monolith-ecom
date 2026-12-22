const { redisClient } = require('../config/redis');
const { revalidateFrontend } = require('../services/revalidate');

let cacheFallbackLogged = false;

redisClient.on('ready', () => {
  cacheFallbackLogged = false;
});

function logCacheFallback() {
  if (cacheFallbackLogged) return;
  console.warn('[cache] Redis is unavailable; bypassing cache and using MongoDB');
  cacheFallbackLogged = true;
}

/**
 * Get data from Redis cache
 * @param {string} key 
 */
const getCache = async (key) => {
  try {
    if (!redisClient.isReady) {
      logCacheFallback();
      return null;
    }
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch (err) {
    console.error(`[cache] Error getting key ${key}:`, err.message);
    logCacheFallback();
    return null;
  }
};

/**
 * Set data in Redis cache with an expiry
 * @param {string} key 
 * @param {any} value 
 * @param {number} ttl - Time to live in seconds (default 60s)
 */
const setCache = async (key, value, ttl = 60) => {
  try {
    if (!redisClient.isReady) {
      logCacheFallback();
      return;
    }
    await redisClient.set(key, JSON.stringify(value), {
      EX: ttl,
    });
  } catch (err) {
    console.error(`[cache] Error setting key ${key}:`, err.message);
    logCacheFallback();
  }
};

/**
 * Delete keys matching a pattern
 * @param {string} pattern 
 */
const clearCachePattern = async (pattern) => {
  try {
    if (!redisClient.isReady) {
      logCacheFallback();
      return;
    }
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(keys);
      console.log(`[cache] Cleared ${keys.length} keys matching ${pattern}`);
    }
  } catch (err) {
    console.error(`[cache] Error clearing pattern ${pattern}:`, err.message);
    logCacheFallback();
  }
};

module.exports = { getCache, setCache, clearCachePattern };

/**
 * Invalidate catalog caches after offer/product changes (design W2 step 8).
 * @param {{slugs?: string[], offerIds?: any[]}} opts
 */
const invalidateCatalog = async ({ slugs = [], offerIds = [] } = {}) => {
  const tasks = [clearCachePattern('listing:*'), clearCachePattern('compare:*'), clearCachePattern('sitemap:*')];
  for (const s of slugs.filter(Boolean)) tasks.push(clearCachePattern(`product:${s}*`));
  if (offerIds.length) tasks.push(redisDel(offerIds.map((id) => `offer:${id}`)));
  await Promise.all(tasks);
  // Product pages are ISR; refresh the home page and every touched product page.
  revalidateFrontend(['/', ...slugs.filter(Boolean).map((s) => `/p/${encodeURIComponent(s)}`)]);
};

async function redisDel(keys) {
  try {
    if (!redisClient.isReady) return;
    await redisClient.del(keys);
  } catch (err) {
    console.error('[cache] Error deleting keys:', err.message);
  }
}

module.exports.invalidateCatalog = invalidateCatalog;
