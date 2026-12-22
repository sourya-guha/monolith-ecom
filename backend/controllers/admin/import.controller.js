const { preview, commit, ImportError } = require('../../services/importer');

const wrap = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req.body && req.body.csv));
  } catch (err) {
    if (err instanceof ImportError) return res.status(err.status).json({ message: err.message, field: 'csv' });
    next(err);
  }
};

exports.preview = wrap(preview);
exports.commit = wrap((csv) => commit(csv));
