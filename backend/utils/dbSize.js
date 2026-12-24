// Database size from db.stats() (FR-35). The free MongoDB tier allows 512 MB.
const mongoose = require('mongoose');

const LIMIT_MB = 512;
const mb = (bytes) => Math.round(((bytes || 0) / (1024 * 1024)) * 10) / 10;

async function dbSize() {
  const s = await mongoose.connection.db.stats();
  const dataMB = mb(s.dataSize);
  const indexMB = mb(s.indexSize);
  return { dataMB, indexMB, totalMB: Math.round((dataMB + indexMB) * 10) / 10, limitMB: LIMIT_MB };
}

module.exports = { dbSize, LIMIT_MB };
