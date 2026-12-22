const router = require('express').Router();
const auth = require('../middleware/auth.middleware');
const role = require('../middleware/role.middleware');
const { syncStores } = require('../controllers/stores.controller');
const offers = require('../controllers/admin/offers.controller');
const links = require('../controllers/admin/links.controller');

// All routes — admin only
router.use(auth, role('admin'));

router.post('/stores/sync', syncStores);
router.post('/links/preview', links.preview);
router.post('/offers', offers.upsert);
router.patch('/offers/:id', offers.update);
router.delete('/offers/:id', offers.remove);

module.exports = router;
