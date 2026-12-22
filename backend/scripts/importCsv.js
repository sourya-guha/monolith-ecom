// Usage: node scripts/importCsv.js <file.csv> [--commit]
// Without --commit this is a dry run (validation only, nothing written).
// WARNING: connects to MONGO_URI from .env — only run deliberately.
require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const { preview, commit } = require('../services/importer');

(async () => {
  const file = process.argv[2];
  if (!file || file.startsWith('--')) { console.error('Usage: node scripts/importCsv.js <file.csv> [--commit]'); process.exit(2); }
  const doCommit = process.argv.includes('--commit');
  const csv = fs.readFileSync(file, 'utf8');
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const p = await preview(csv);
    console.log(`Rows: ${p.total}, valid: ${p.valid}, invalid: ${p.invalid}`);
    for (const r of p.rows.filter((x) => !x.ok)) console.log(`  row ${r.row}: ${r.errors.map((e) => `${e.field}: ${e.message}`).join('; ')}`);
    if (!doCommit) { console.log('Dry run. Re-run with --commit to write.'); return; }
    const c = await commit(csv);
    console.log('Summary:', JSON.stringify(c.summary));
    for (const r of c.results.filter((x) => x.status === 'failed')) console.log(`  row ${r.row} failed: ${r.message}`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
