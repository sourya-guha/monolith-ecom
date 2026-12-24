const router = require('express').Router();
const c = require('../controllers/public/catalog.controller');

router.get('/categories', c.categories);
router.get('/stores', c.stores);
router.get('/products', c.products);
router.get('/products/:slug', c.product);
router.get('/products/:slug/price-history', c.priceHistory);
router.get('/compare', c.compare);
router.get('/articles', c.articles);
router.get('/articles/:slug', c.article);
router.get('/sitemap-data', c.sitemapData);

// v2 category tree (W8). '/categories/tree' must come before '/categories/:slug'.
router.get('/categories/tree', c.categoryTree);
router.get('/categories/:slug', c.categoryDetail);

module.exports = router;
