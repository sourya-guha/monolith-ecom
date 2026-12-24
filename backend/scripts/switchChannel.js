// Re-creates every offer's Cuelinks tracking link on one channel (website), e.g. after adding sanavia.in
// as a new Cuelinks channel. Links already on that channel are skipped.
//
//   node scripts/switchChannel.js --channel 344872            # dry run: lists what would change
//   node scripts/switchChannel.js --channel 344872 --commit   # writes; old links saved to backend/data/
//   node scripts/switchChannel.js --restore data/channel-backup-<time>.json
//
// A link is only replaced when Cuelinks returns an affiliated link on the requested channel;
// otherwise the old link stays and the offer is reported. With --include-paused, links whose
// campaign is paused keep their URL but get the new cid, ready for when the campaign returns.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const commit = args.includes('--commit');
const keepPaused = args.includes('--include-paused'); // also move links whose campaign is paused
const restoreFile = arg('--restore');
const channel = arg('--channel') || process.env.CUELINKS_CHANNEL_ID;
if (channel) process.env.CUELINKS_CHANNEL_ID = channel; // read by convertLink

const cuelinks = require('../services/cuelinks');
const Offer = require('../models/Offer');

const cidOf = (url) => { try { return new URL(url).searchParams.get('cid'); } catch { return null; } };

async function restore(file) {
  const rows = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'));
  for (const r of rows) await Offer.updateOne({ _id: r._id }, { $set: { affiliateUrl: r.affiliateUrl } });
  console.log(`Restored ${rows.length} offer link(s) from ${file}`);
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  if (restoreFile) return restore(restoreFile);

  const target = cuelinks.channelId();
  if (!target) throw new Error('Pass --channel <id> (digits) or set CUELINKS_CHANNEL_ID.');

  const offers = await Offer.find({ affiliateUrl: /linksredirect\.com/ }).select('storeUrl affiliateUrl').lean();
  const todo = offers.filter((o) => cidOf(o.affiliateUrl) !== String(target));
  console.log(`${offers.length} Cuelinks link(s); ${todo.length} not on channel ${target}.${commit ? '' : ' (dry run)'}`);

  const changed = [];
  const failed = [];
  for (const o of todo) {
    try {
      const r = await cuelinks.convertLink(o.storeUrl);
      if (!r.affiliated && keepPaused) {
        // Campaign paused: keep the existing link but move its cid, so it earns on the new channel
        // as soon as Cuelinks lists the store again.
        const u = new URL(o.affiliateUrl);
        u.searchParams.set('cid', String(target));
        changed.push({ _id: o._id, affiliateUrl: o.affiliateUrl, next: u.toString() });
        console.log(`  ${o._id}  cid ${cidOf(o.affiliateUrl)} -> ${target}  ${new URL(o.storeUrl).hostname} (campaign paused; cid only)`);
        continue;
      }
      if (!r.affiliated || cidOf(r.trackingUrl) !== String(target)) {
        failed.push({ id: o._id, why: r.affiliated ? `got cid ${cidOf(r.trackingUrl)}` : 'not affiliated' });
        continue;
      }
      changed.push({ _id: o._id, affiliateUrl: o.affiliateUrl, next: r.trackingUrl });
      console.log(`  ${o._id}  cid ${cidOf(o.affiliateUrl)} -> ${target}  ${new URL(o.storeUrl).hostname}`);
    } catch (e) {
      failed.push({ id: o._id, why: e.message });
    }
  }

  if (commit && changed.length) {
    const dir = path.join(__dirname, '..', 'data');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `channel-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(file, JSON.stringify(changed.map(({ _id, affiliateUrl }) => ({ _id, affiliateUrl })), null, 2));
    for (const c of changed) await Offer.updateOne({ _id: c._id }, { $set: { affiliateUrl: c.next } });
    console.log(`Updated ${changed.length}. Old links saved to ${path.relative(path.join(__dirname, '..'), file)}`);
  } else {
    console.log(`${changed.length} would change.${commit ? '' : ' Re-run with --commit to write.'}`);
  }
  for (const f of failed) console.log(`  kept old link for ${f.id}: ${f.why}`);
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
