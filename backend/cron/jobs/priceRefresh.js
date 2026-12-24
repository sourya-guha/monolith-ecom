// W7 job wrapper (FR-35): lock, run log (JobRun) and database size around services/feeds/refresh.js.
const JobRun = require('../../models/JobRun');
const { refreshPrices } = require('../../services/feeds/refresh');
const { withLock } = require('../../utils/lock');
const { dbSize } = require('../../utils/dbSize');

const JOB = 'priceRefresh';
const LOCK_KEY = 'lock:priceRefresh';
const LOCK_TTL_SEC = 30 * 60;

// In-process guard as well as the Redis lock: Run now must refuse while a run is in progress
// even when Redis is down (withLock then runs unlocked).
let running = false;

async function runJob(trigger, refreshOpts, onStart) {
  const run = await JobRun.create({ job: JOB, trigger, startedAt: new Date() });
  if (onStart) onStart(run._id);
  try {
    const r = await refreshPrices(refreshOpts);
    let size = null;
    try { size = await dbSize(); } catch (e) { r.errors.push({ scope: 'dbSize', message: e.message }); }
    run.summary = { ...r.summary, dbSizeMB: size ? size.totalMB : null };
    run.status = r.status;
    run.errorLog = r.errors;
  } catch (e) {
    run.status = 'failed';
    run.errorLog = [...(run.errorLog || []), { scope: 'job', message: e.message }];
  }
  run.finishedAt = new Date();
  await run.save();
  console.info(`[priceRefresh] ${run.status}`, JSON.stringify(run.summary || {}));
  return run.toObject();
}

/**
 * Starts a run. Resolves as soon as the JobRun exists (or the lock is refused):
 *   { ran: false }                        lock held: another run is in progress
 *   { ran: true, runId, done: Promise }   done resolves to the finished JobRun
 */
function startPriceRefresh({ trigger = 'cron', ...refreshOpts } = {}) {
  if (running) return Promise.resolve({ ran: false });
  running = true;
  return new Promise((resolve, reject) => {
    let started = false;
    const done = withLock(LOCK_KEY, LOCK_TTL_SEC, () => runJob(trigger, refreshOpts, (runId) => {
      started = true;
      resolve({ ran: true, runId, done: done.then((r) => r.result) });
    }))
      .then((r) => { if (!r.ran) resolve({ ran: false }); return r; })
      .catch((e) => { if (!started) reject(e); throw e; })
      .finally(() => { running = false; });
    done.catch(() => {}); // surfaced through the promise handed out above
  });
}

// For the scheduler: waits for the whole run. { ran:false } when the lock is held.
async function priceRefresh(opts = {}) {
  const r = await startPriceRefresh({ trigger: 'cron', ...opts });
  if (!r.ran) return r;
  return { ran: true, result: await r.done };
}

module.exports = { priceRefresh, startPriceRefresh, JOB, LOCK_KEY };
