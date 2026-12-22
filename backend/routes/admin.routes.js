const router = require('express').Router();
const auth = require('../middleware/auth.middleware');
const role = require('../middleware/role.middleware');
const { getAllProducts, deleteProduct } = require('../controllers/admin.controller');
const { syncStores } = require('../controllers/stores.controller');

// All routes — admin only
router.use(auth, role('admin'));

router.get('/products', getAllProducts);
router.delete('/products/:id', deleteProduct);
router.post('/stores/sync', syncStores);

module.exports = router;
