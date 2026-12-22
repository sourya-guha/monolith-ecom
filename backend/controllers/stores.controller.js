const { syncCampaigns } = require('../cron/jobs/syncCampaigns');

// POST /api/admin/stores/sync
exports.syncStores = async (req, res, next) => {
  try {
    const r = await syncCampaigns();
    if (!r.ran) return res.status(409).json({ message: 'A campaign sync is already running' });
    const { conflicts, ...rest } = r.result;
    res.json({ success: true, summary: { ...rest, conflicts: conflicts.length } });
  } catch (err) {
    next(err);
  }
};
