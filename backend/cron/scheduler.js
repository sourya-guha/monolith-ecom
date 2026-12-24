const cron = require('node-cron');
const { syncCampaigns } = require('./jobs/syncCampaigns');

const { syncTransactions } = require('./jobs/syncTransactions');
const { nightlyRecompute } = require('./jobs/nightlyRecompute');
const { priceRefresh } = require('./jobs/priceRefresh');

const TZ = 'Asia/Kolkata';

const run = (name, fn) => async () => {
  try {
    const r = await fn();
    if (r && r.ran === false) console.info(`[Cron] ${name} skipped: lock held elsewhere`);
  } catch (e) {
    console.error(`[Cron] ${name} failed:`, e.message);
  }
};

const startCronJobs = () => {
  cron.schedule('0 3 * * *', run('syncCampaigns', syncCampaigns), { timezone: TZ, name: 'syncCampaigns' });
  cron.schedule('0 4 * * *', run('syncTransactions', syncTransactions), { timezone: TZ, name: 'syncTransactions' });
  cron.schedule('0 2 * * *', run('nightlyRecompute', nightlyRecompute), { timezone: TZ, name: 'nightlyRecompute' });
  cron.schedule('30 3 * * *', run('priceRefresh', priceRefresh), { timezone: TZ, name: 'priceRefresh' });
  console.log('[Cron] priceRefresh scheduled 03:30 IST.');
  console.log('[Cron] Scheduler initialized: nightlyRecompute 02:00, syncCampaigns 03:00, syncTransactions 04:00 IST.');
};

module.exports = { startCronJobs };
