const mongoose = require('mongoose');

// Small key/value store for job cursors (e.g. transactions updated_since).
const syncStateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: mongoose.Schema.Types.Mixed,
}, { timestamps: true });

module.exports = mongoose.model('SyncState', syncStateSchema);
