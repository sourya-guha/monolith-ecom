// Seeds the category tree (design W8) from backend/seed/categoryTree.js.
//
//   node scripts/seedCategoryTree.js            # dry run: prints what would be created / updated, writes nothing
//   node scripts/seedCategoryTree.js --commit   # writes
//
// Idempotent: upserts by slug and sets only kind, tier, parentId and order (plus icon/intro when empty).
// Never deletes a category, never renames one, never overwrites an existing intro, specFields or scoreConfig.
// Reversible: clear parentId on the types / deactivate the groups.
const Category = require('../models/Category');
const { TREE } = require('../seed/categoryTree');

const sameId = (a, b) => String(a ?? '') === String(b ?? '');

// Fields the seed owns, compared with what's stored. `intro` and `icon` are filled only when empty.
function diff(doc, want) {
  const set = {};
  for (const k of ['kind', 'tier', 'order']) if (doc[k] !== want[k]) set[k] = want[k];
  if (!sameId(doc.parentId, want.parentId)) set.parentId = want.parentId;
  for (const k of ['intro', 'icon']) if (want[k] && !doc[k]) set[k] = want[k];
  return set;
}

async function seedTree({ commit = false, tree = TREE, log = () => {} } = {}) {
  const report = { commit, groups: 0, types: 0, creates: [], updates: [], unchanged: 0 };
  const slugs = tree.flatMap((g) => [g.slug, ...g.types.map((x) => x.slug)]);
  const existing = new Map((await Category.find({ slug: { $in: slugs } }).lean()).map((c) => [c.slug, c]));

  async function upsert(want, label) {
    const doc = existing.get(want.slug);
    if (!doc) {
      report.creates.push({ slug: want.slug, name: want.name, kind: want.kind, tier: want.tier, parent: label });
      if (!commit) return { _id: `(new:${want.slug})` };
      const created = await Category.create({ ...want, active: true });
      return created;
    }
    // A v1 category's own data (intro, specFields, scoreConfig, name) stays as it is.
    const set = diff(doc, want);
    if (!Object.keys(set).length) { report.unchanged++; return doc; }
    report.updates.push({ slug: want.slug, set: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, k === 'parentId' ? label : v])) });
    if (commit) await Category.updateOne({ _id: doc._id }, { $set: set });
    return doc;
  }

  for (const [gi, g] of tree.entries()) {
    report.groups++;
    const group = await upsert({
      slug: g.slug, name: g.name, kind: 'group', tier: g.tier, order: gi + 1, parentId: null,
      ...(g.intro ? { intro: g.intro } : {}), ...(g.icon ? { icon: g.icon } : {}),
    }, null);
    for (const [ti, ty] of g.types.entries()) {
      report.types++;
      // In a dry run a group that doesn't exist yet has a placeholder id: its types show as re-parented.
      await upsert({ slug: ty.slug, name: ty.name, kind: 'type', tier: g.tier, order: ti + 1, parentId: group._id }, g.slug);
    }
    log(`${g.slug} (tier ${g.tier}): ${g.types.length} types`);
  }
  return report;
}

function printReport(r, out = console.log) {
  out(`${r.commit ? 'Seeded' : 'Dry run'}: ${r.groups} groups, ${r.types} types -> `
    + `${r.creates.length} to create, ${r.updates.length} to update, ${r.unchanged} unchanged`);
  for (const c of r.creates) out(`  + ${c.kind} ${c.slug} "${c.name}" tier ${c.tier}${c.parent ? ` under ${c.parent}` : ''}`);
  for (const u of r.updates) out(`  ~ ${u.slug} ${JSON.stringify(u.set)}`);
  if (!r.commit) out('Re-run with --commit to write.');
}

module.exports = { seedTree, printReport };

if (require.main === module) {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
  const mongoose = require('mongoose');
  const commit = process.argv.includes('--commit');
  mongoose.connect(process.env.MONGO_URI)
    .then(() => seedTree({ commit }))
    .then(async (r) => {
      printReport(r);
      if (!commit) return;
      // New groups/types start hidden until they have products (FR-42).
      const { recomputeVisibility, recomputeIndexable } = require('../services/categoryTree');
      console.log(`Visibility: ${JSON.stringify(await recomputeVisibility())}, indexable: ${JSON.stringify(await recomputeIndexable())}`);
      await require('../utils/cache').invalidateCatalog();
    })
    .catch((e) => { console.error('Failed:', e.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}
