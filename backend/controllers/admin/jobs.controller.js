// FR-35: job run history, Run now, database size.
const JobRun = require('../../models/JobRun');
const { startPriceRefresh } = require('../../cron/jobs/priceRefresh');
const { dbSize } = require('../../utils/dbSize');

// Jobs that can be started from the admin.
const RUNNABLE = {
  priceRefresh: (opts) => startPriceRefresh({ ...opts, trigger: 'admin' }),
};

exports.runs = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const runs = await JobRun.find({ job: String(req.params.job) }).sort({ startedAt: -1 }).limit(limit).lean();
    res.json({ runs });
  } catch (err) { next(err); }
};

exports.run = async (req, res, next) => {
  try {
    const start = RUNNABLE[req.params.job];
    if (!start) return res.status(404).json({ message: 'Unknown job' });
    const r = await start({});
    if (!r.ran) return res.status(409).json({ message: 'A run is already in progress' });
    r.done.catch((e) => console.error(`[jobs] ${req.params.job} failed:`, e.message));
    res.status(202).json({ runId: r.runId });
  } catch (err) { next(err); }
};

exports.dbSize = async (req, res, next) => {
  try {
    res.json(await dbSize());
  } catch (err) { next(err); }
};

// Test hook: lets tests replace a job's starter.
exports._runnable = RUNNABLE;
