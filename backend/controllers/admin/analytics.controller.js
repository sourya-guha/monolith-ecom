// GET /api/admin/analytics/summary?from&to (FR-21). Days are bucketed in IST.
const Click = require('../../models/Click');
const Conversion = require('../../models/Conversion');
const Store = require('../../models/Store');
const Product = require('../../models/Product');

const DAY = 24 * 3600 * 1000;
const TZ = 'Asia/Kolkata';
const LOST = /reject|cancel|declin|invalid|void/i;
const r2 = (n) => Math.round((n || 0) * 100) / 100;

function parseRange(q) {
  const to = q.to ? new Date(q.to) : new Date();
  const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * DAY);
  if (Number.isNaN(to.getTime()) || Number.isNaN(from.getTime())) return null;
  // a bare date as `to` means "through the end of that day"
  if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) to.setTime(to.getTime() + DAY - 1);
  return from > to ? null : { from, to };
}

exports.summary = async (req, res, next) => {
  try {
    const range = parseRange(req.query);
    if (!range) return res.status(400).json({ message: 'from/to must be valid dates with from <= to', field: 'from' });
    const { from, to } = range;
    const clickMatch = { isBot: { $ne: true }, createdAt: { $gte: from, $lte: to } };
    const convMatch = { transactionDate: { $gte: from, $lte: to } };

    const [byDay, clicksByStore, clicksByProduct, convByStore, convStatus] = await Promise.all([
      Click.aggregate([{ $match: clickMatch },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, clicks: { $sum: 1 } } },
        { $sort: { _id: 1 } }]),
      Click.aggregate([{ $match: clickMatch }, { $group: { _id: '$storeId', clicks: { $sum: 1 } } }]),
      Click.aggregate([{ $match: clickMatch }, { $group: { _id: '$productId', clicks: { $sum: 1 } } },
        { $sort: { clicks: -1 } }, { $limit: 10 }]),
      Conversion.aggregate([{ $match: convMatch },
        { $group: { _id: { store: '$storeId', status: '$status' }, n: { $sum: 1 }, commission: { $sum: '$commission' }, sale: { $sum: '$saleAmount' } } }]),
      Conversion.aggregate([{ $match: convMatch },
        { $group: { _id: '$status', n: { $sum: 1 }, commission: { $sum: '$commission' } } }]),
    ]);

    const storeIds = new Set([...clicksByStore.map((c) => String(c._id)), ...convByStore.map((c) => String(c._id.store))]);
    storeIds.delete('null'); storeIds.delete('undefined');
    const stores = await Store.find({ _id: { $in: [...storeIds] } }).select('name slug').lean();
    const storeMap = new Map(stores.map((s) => [String(s._id), s]));

    const rows = new Map();
    const row = (id) => {
      const k = String(id);
      if (!rows.has(k)) {
        const s = storeMap.get(k);
        rows.set(k, { storeId: id || null, name: s ? s.name : 'Unknown', slug: s ? s.slug : null, clicks: 0, conversions: 0, commission: 0, saleAmount: 0 });
      }
      return rows.get(k);
    };
    for (const c of clicksByStore) row(c._id).clicks += c.clicks;
    for (const c of convByStore) {
      const x = row(c._id.store);
      x.conversions += c.n;
      x.saleAmount += c.sale || 0;
      if (!LOST.test(c._id.status || '')) x.commission += c.commission || 0;
    }
    const byStore = [...rows.values()].map((x) => ({
      ...x, commission: r2(x.commission), saleAmount: r2(x.saleAmount),
      conversionRate: x.clicks ? r2((x.conversions / x.clicks) * 100) : 0,
      epc: x.clicks ? r2(x.commission / x.clicks) : 0,
    })).sort((a, b) => b.clicks - a.clicks || b.commission - a.commission);

    const prods = await Product.find({ _id: { $in: clicksByProduct.map((c) => c._id) } }).select('title slug').lean();
    const pMap = new Map(prods.map((p) => [String(p._id), p]));
    const topProducts = clicksByProduct.map((c) => ({
      productId: c._id, title: pMap.get(String(c._id))?.title || '(deleted)', slug: pMap.get(String(c._id))?.slug || null, clicks: c.clicks,
    }));

    const clicks = byDay.reduce((a, d) => a + d.clicks, 0);
    const conversions = convStatus.reduce((a, c) => a + c.n, 0);
    const commission = convStatus.filter((c) => !LOST.test(c._id || '')).reduce((a, c) => a + (c.commission || 0), 0);
    res.json({
      range: { from, to },
      totals: {
        clicks, conversions, commission: r2(commission),
        conversionRate: clicks ? r2((conversions / clicks) * 100) : 0,
        epc: clicks ? r2(commission / clicks) : 0,
      },
      commissionByStatus: Object.fromEntries(convStatus.map((c) => [c._id || 'unknown', { count: c.n, commission: r2(c.commission) }])),
      clicksByDay: byDay.map((d) => ({ date: d._id, clicks: d.clicks })),
      byStore, topProducts,
    });
  } catch (err) { next(err); }
};
