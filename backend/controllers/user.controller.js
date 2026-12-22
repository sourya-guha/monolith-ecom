const User = require('../models/User');
const Product = require('../models/Product');
const mongoose = require('mongoose');
const { logDependencyError } = require('../utils/dependency-logger');

// Get profile
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Update profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, email, firstName, lastName } = req.body;
    const computedName =
      typeof name === 'string' && name.trim()
        ? name.trim()
        : `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim();

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { ...(computedName ? { name: computedName } : {}), ...(email ? { email } : {}) },
      { new: true }
    ).select('-password');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const { getCache, setCache } = require('../utils/cache');

// Get all products (for browsing)
exports.getAllProducts = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 100);
    const skip = (page - 1) * limit;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    // Create a unique cache key
    const cacheKey = `products:page:${page}:limit:${limit}:search:${search}:category:${category}`;

    // Try to get from cache
    const cachedData = await getCache(cacheKey);
    if (cachedData) {
      console.log(`[cache] HIT for ${cacheKey}`);
      return res.json(cachedData);
    }

    console.log(`[cache] MISS for ${cacheKey} - Querying DB...`);

    const filter = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }
    if (category) {
      filter.category = category;
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    const responsePayload = {
      success: true,
      data: products,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    };

    // Store in cache for 60 seconds
    await setCache(cacheKey, responsePayload, 60);

    res.json(responsePayload);
  } catch (err) {
    logDependencyError('mongodb', 'list_products', err, {
      readyState: mongoose.connection.readyState,
    });
    res.status(mongoose.connection.readyState === 1 ? 500 : 503).json({
      success: false,
      message: mongoose.connection.readyState === 1
        ? 'Unable to load products right now.'
        : 'Database is temporarily unavailable. Please try again later.',
    });
  }
};

exports.getProductCategories = async (req, res) => {
  try {
    const categories = await Product.distinct('category', { category: { $ne: null } });
    res.json({ success: true, data: categories.filter(Boolean).sort() });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Get single product
exports.getProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ success: true, data: product });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
