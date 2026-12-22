// Denormalised price fields on Product + price history (design W2 step 6-7, W6).
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');
const Category = require('../models/Category');

const round2 = (n) => Math.round(n * 100) / 100;

function computeValueMetric(key, price, product) {
  const s = product.supplement || {};
  const servings = s.servingsPerPack;
  if (!(price > 0) || !(servings > 0)) return null;
  if (key === 'pricePerServing') return round2(price / servings);
  if (key === 'pricePerGramProtein') {
    return s.proteinPerServingG > 0 ? round2(price / (servings * s.proteinPerServingG)) : null;
  }
  return null;
}

// Cheapest active, in-stock offer -> lowestPrice, lowestOfferId, offerCount, valueMetric.
async function recomputeProduct(productId) {
  const product = await Product.findById(productId);
  if (!product) return null;
  const offers = await Offer.find({ productId, status: 'active', inStock: true }).sort({ price: 1 });
  const best = offers[0];
  const category = await Category.findById(product.categoryId).select('valueMetric').lean();
  const key = category && category.valueMetric && category.valueMetric.key;

  product.lowestPrice = best ? best.price : null;
  product.lowestOfferId = best ? best._id : null;
  product.offerCount = offers.length;
  product.valueMetric = best && key ? computeValueMetric(key, best.price, product) : null;
  await product.save();
  return product;
}

// Writes a PriceHistory row when the price changed (or the offer is new: oldPrice == null).
async function recordPriceChange(offer, oldPrice) {
  if (oldPrice != null && oldPrice === offer.price) return null;
  return PriceHistory.create({ offerId: offer._id, productId: offer.productId, price: offer.price, at: new Date() });
}

module.exports = { recomputeProduct, recordPriceChange, computeValueMetric };
