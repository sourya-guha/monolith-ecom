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

// The one PriceHistory writer (FR-31). Writes a row when the price OR the stock status changed,
// or when the offer is new (no previous values). Every writer (Quick Add, CSV, feed import,
// price refresh, admin edits) calls it the same way:
//   recordPriceChange(offer, { oldPrice, oldInStock })   // values before the change
//   recordPriceChange(offer, {})                        // new offer
async function recordPriceChange(offer, prev = {}) {
  const { oldPrice = null, oldInStock = null } = (prev && typeof prev === 'object') ? prev : { oldPrice: prev };
  const isNew = oldPrice == null && oldInStock == null;
  const priceChanged = oldPrice != null && oldPrice !== offer.price;
  const stockChanged = oldInStock != null && !!oldInStock !== !!offer.inStock;
  if (!isNew && !priceChanged && !stockChanged) return null;
  return PriceHistory.create({
    offerId: offer._id, productId: offer.productId, storeId: offer.storeId,
    price: offer.price, inStock: offer.inStock !== false, at: new Date(),
  });
}

module.exports = { recomputeProduct, recordPriceChange, computeValueMetric };
