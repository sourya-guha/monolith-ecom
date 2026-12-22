// Scheduled jobs (price refresh, campaign sync) are added in Phase 2/3.
const startCronJobs = () => {
  console.log('[Cron] Scheduler initialized (no jobs registered yet).');
};

module.exports = { startCronJobs };
