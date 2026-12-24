// One row per run of a background job (price refresh, link check, ...). Kept 180 days (design §2).
const mongoose = require('mongoose');

const TTL_DAYS = 180;

const jobRunSchema = new mongoose.Schema({
  job: { type: String, required: true }, // 'priceRefresh' | 'linkCheck' | ...
  startedAt: { type: Date, default: Date.now },
  finishedAt: Date,
  status: { type: String, enum: ['running', 'ok', 'partial', 'failed'], default: 'running' },
  trigger: { type: String, enum: ['cron', 'admin', 'script'], default: 'cron' },
  summary: mongoose.Schema.Types.Mixed,
  // 'errors' is reserved by Mongoose documents, hence errorLog
  errorLog: [{ _id: false, scope: String, message: String }],
});

jobRunSchema.index({ job: 1, startedAt: -1 });
jobRunSchema.index({ startedAt: 1 }, { expireAfterSeconds: TTL_DAYS * 24 * 3600 });

module.exports = mongoose.model('JobRun', jobRunSchema);
module.exports.TTL_DAYS = TTL_DAYS;
