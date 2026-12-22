const mongoose = require('mongoose');
const Store = require('../../models/Store');

exports.patchSchema = {
  logo: { type: 'string', max: 500 },
  active: { type: 'boolean' },
  notes: { type: 'string', max: 2000 },
  name: { type: 'string', min: 1, max: 100 },
};

exports.list = async (req, res, next) => {
  try {
    const f = {};
    if (req.query.status) f['cuelinks.accessStatus'] = String(req.query.status);
    if (req.query.q) f.name = new RegExp(String(req.query.q).slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, parseInt(req.query.limit, 10) || 50);
    const [items, total] = await Promise.all([
      Store.find(f).sort({ 'cuelinks.epc90d': -1, name: 1 }).skip((page - 1) * limit).limit(limit),
      Store.countDocuments(f),
    ]);
    res.json({ items, page, total, totalPages: Math.ceil(total / limit) });
  } catch (err) { next(err); }
};

exports.get = async (req, res, next) => {
  try {
    const s = mongoose.isValidObjectId(req.params.id) && await Store.findById(req.params.id);
    if (!s) return res.status(404).json({ message: 'Store not found' });
    res.json({ store: s });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const s = mongoose.isValidObjectId(req.params.id) && await Store.findById(req.params.id);
    if (!s) return res.status(404).json({ message: 'Store not found' });
    s.set(req.body);
    await s.save();
    res.json({ store: s });
  } catch (err) { next(err); }
};
