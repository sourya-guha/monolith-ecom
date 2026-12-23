// Denormalised price fields on Product + price history (design W2 step 6-7, W6).
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const PriceHistory = require('../models/PriceHistory');
const Category = require('../models/Category');

const round2 = (n) => Math.round(n * 100) / 100;

// Reads a number from the supplement block first, then from specs (CSV imports fill specs only).
function supplementNumber(product, key) {
  const fromSupplement = product.supplement && product.supplement[key];
  if (fromSupplement > 0) return fromSupplement;
  const specs = product.specs;
  const fromSpecs = specs && (typeof specs.get === 'function' ? specs.get(key) : specs[key]);
  const n = Number(fromSpecs);
  return n > 0 ? n : undefined;
}

function computeValueMetric(key, price, product) {
  const servings = supplementNumber(product, 'servingsPerPack');
  if (!(price > 0) || !(servings > 0)) return null;
  if (key === 'pricePerServing') return round2(price / servings);
  if (key === 'pricePerGramProtein') {
    const protein = supplementNumber(product, 'proteinPerServingG');
    return protein > 0 ? round2(price / (servings * protein)) : null;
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
