const router = require('express').Router();
const auth = require('../middleware/auth.middleware');
const role = require('../middleware/role.middleware');

const {
  getProfile,
  updateProfile,
  getAllProducts,
  getProductCategories,
  getProduct
} = require('../controllers/user.controller');

// Public routes — no login needed
router.get('/products/categories', getProductCategories);
router.get('/products', getAllProducts);
router.get('/products/:id', getProduct);

// Protected routes — login needed
router.get('/profile', auth, role('admin'), getProfile);
router.put('/profile', auth, role('admin'), updateProfile);

module.exports = router;