// Crawler / tool user agents that should not be counted as clicks (W1 step 4).
const BOT_RE = new RegExp([
  'bot\\b', 'bot/', 'crawl', 'spider', 'slurp', 'mediapartners', 'adsbot', 'lighthouse', 'pagespeed',
  'headless', 'phantomjs', 'puppeteer', 'playwright', 'selenium', 'python-requests', 'python-urllib',
  'aiohttp', 'httpx', 'curl/', 'wget/', 'libwww', 'go-http-client', 'okhttp', 'java/', 'axios/',
  'node-fetch', 'undici', 'postman', 'insomnia', 'facebookexternalhit', 'whatsapp', 'telegrambot',
  'slackbot', 'discordbot', 'linkedinbot', 'twitterbot', 'embedly', 'preview', 'monitor', 'uptime',
  'pingdom', 'semrush', 'ahrefs', 'mj12', 'dotbot', 'petalbot', 'yandex', 'baiduspider', 'bytespider',
  'gptbot', 'claudebot', 'ccbot', 'perplexity', 'applebot', 'bingpreview', 'duckduckbot',
].join('|'), 'i');

function isBot(ua) {
  if (!ua || typeof ua !== 'string' || ua.length < 10) return true;
  return BOT_RE.test(ua);
}

module.exports = { isBot };
