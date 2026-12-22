const router = require('express').Router();
const auth = require('../middleware/auth.middleware');
const role = require('../middleware/role.middleware');
const { syncStores } = require('../controllers/stores.controller');
const links = require('../controllers/admin/links.controller');

// All routes — admin only
router.use(auth, role('admin'));

router.post('/stores/sync', syncStores);
router.post('/links/preview', links.preview);

module.exports = router;
