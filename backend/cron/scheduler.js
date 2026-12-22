const cron = require('node-cron');
const { syncCampaigns } = require('./jobs/syncCampaigns');

const { syncTransactions } = require('./jobs/syncTransactions');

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
  console.log('[Cron] Scheduler initialized: syncCampaigns 03:00 IST, syncTransactions 04:00 IST.');
};

module.exports = { startCronJobs };
