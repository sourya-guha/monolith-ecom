// The stores whose public Shopify feed (/products.json) Sanavia reads: used by the feed import
// (scripts/importFeeds.js) and the daily price refresh (services/feeds/refresh.js).
const FEED_STORES = [
  'purenutrition.in', 'steadfastnutrition.in', 'swisse.co.in', 'neuherbs.com',
  'gonoise.com', 'boldfit.com',
  'mysleepwell.com', 'sleepycat.in', 'kurlon.com',
];

module.exports = { FEED_STORES };
