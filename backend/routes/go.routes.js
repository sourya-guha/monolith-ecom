const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { go } = require('../controllers/go.controller');

const goLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' },
});

router.get('/:offerId', goLimiter, go);

module.exports = router;
