// Imports products from the Shopify stores' public feeds (services/feeds).
//
//   node scripts/importFeeds.js                       # dry run, all stores: counts only, writes nothing
//   node scripts/importFeeds.js --commit              # creates/updates published products + offers
//   node scripts/importFeeds.js --store kurlon.com    # one store (dry run unless --commit)
//
// Only products that fit an existing Sanavia category and pass the content rules are stored.
// Needs MONGO_URI; --commit also calls the Cuelinks API (CUELINKS_CHANNEL_ID decides the channel).
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const mongoose = require('mongoose');
const { importStore } = require('../services/feeds/importFeed');

const FEED_STORES = [
  'purenutrition.in', 'steadfastnutrition.in', 'swisse.co.in', 'neuherbs.com',
  'gonoise.com', 'boldfit.com',
  'mysleepwell.com', 'sleepycat.in', 'kurlon.com',
];

const args = process.argv.slice(2);
const commit = args.includes('--commit');
const only = args.includes('--store') ? [args[args.indexOf('--store') + 1]] : FEED_STORES;
const verbose = args.includes('--verbose');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const totals = { created: 0, updated: 0, inactive: 0, failed: 0 };
  for (const domain of only) {
    try {
      const r = await importStore(domain, { commit, log: verbose ? console.log : () => {} });
      for (const k of Object.keys(totals)) totals[k] += r[k];
      console.log(`${domain}: feed ${r.feedProducts}, selected ${r.selected} -> ${commit ? '' : 'would be '}created ${r.created}, updated ${r.updated}`
        + `${r.inactive ? `, inactive offers ${r.inactive}` : ''}${r.failed ? `, FAILED ${r.failed}` : ''}`);
      for (const e of r.errors.slice(0, 5)) console.log(`    ! ${e}`);
    } catch (e) {
      console.log(`${domain}: ERROR ${e.message}`);
    }
  }
  console.log(`\n${commit ? 'Done' : 'Dry run'}: ${JSON.stringify(totals)}${commit ? '' : '. Re-run with --commit to import.'}`);
  if (commit) await afterImport();
}

// Category visibility + thin-page flags follow the new products (design W8).
async function afterImport() {
  const { recomputeVisibility, recomputeIndexable } = require('../services/categoryTree');
  const { invalidateCatalog } = require('../utils/cache');
  console.log(`Visibility: ${JSON.stringify(await recomputeVisibility())}, indexable: ${JSON.stringify(await recomputeIndexable())}`);
  await invalidateCatalog();
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
