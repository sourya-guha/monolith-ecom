const router = require('express').Router();
const auth = require('../middleware/auth.middleware');
const role = require('../middleware/role.middleware');
const { syncStores } = require('../controllers/stores.controller');
const offers = require('../controllers/admin/offers.controller');
const { validate } = require('../middleware/validate');
const products = require('../controllers/admin/products.controller');
const categories = require('../controllers/admin/categories.controller');
const articles = require('../controllers/admin/articles.controller');
const stores = require('../controllers/admin/stores.controller');
const analytics = require('../controllers/admin/analytics.controller');
const importer = require('../controllers/admin/import.controller');
const links = require('../controllers/admin/links.controller');

// All routes — admin only
router.use(auth, role('admin'));

router.post('/stores/sync', syncStores);
router.get('/stores', stores.list);
router.get('/stores/:id', stores.get);
router.patch('/stores/:id', validate(stores.patchSchema, { partial: true }), stores.update);

const crud = (path, c) => {
  router.get(path, c.list);
  router.get(`${path}/:id`, c.get);
  router.post(path, validate(c.schema), c.create);
  router.patch(`${path}/:id`, validate(c.schema, { partial: true }), c.update);
  router.put(`${path}/:id`, validate(c.schema, { partial: true }), c.update);
  router.delete(`${path}/:id`, c.remove);
};
crud('/products', products);
crud('/categories', categories);
crud('/articles', articles);
router.post('/links/preview', links.preview);
router.post('/offers', offers.upsert);
router.patch('/offers/:id', offers.update);
router.delete('/offers/:id', offers.remove);
router.post('/import/preview', importer.preview);
router.post('/import/commit', importer.commit);
router.get('/analytics/summary', analytics.summary);

// v2 price tracking (FR-32, FR-35)
const jobs = require('../controllers/admin/jobs.controller');
router.get('/jobs/:job/runs', jobs.runs);
router.post('/jobs/:job/run', jobs.run);
router.get('/system/db-size', jobs.dbSize);
router.get('/price-anomalies', offers.anomalies);
router.post('/price-anomalies/:offerId', offers.resolveAnomaly);

module.exports = router;
