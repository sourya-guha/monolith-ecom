// Idempotent upsert of Tier 1 categories (by slug).
// Usage: node scripts/seedCategories.js   (reads MONGO_URI)
const Category = require('../models/Category');

const num = (key, label, unit, better, filterable = true) =>
  ({ key, label, type: 'number', unit, compareBetter: better, filterable });
const bool = (key, label, filterable = true) =>
  ({ key, label, type: 'bool', filterable, compareBetter: 'high' });
const en = (key, label, enumValues, filterable = true) =>
  ({ key, label, type: 'enum', enumValues, filterable });
const sc = (key, label, weight, source = 'manual', specKey) =>
  ({ key, label, weight, source, ...(specKey ? { specKey } : {}) });

const PRICE_PER_SERVING = { key: 'pricePerServing', label: 'Price per serving' };

const CATEGORIES = [
  {
    name: 'Protein Powder', slug: 'protein', icon: 'dumbbell', order: 1,
    goals: ['fitness-muscle', 'daily-nutrition', 'weight-diet'],
    valueMetric: { key: 'pricePerGramProtein', label: 'Price per gram of protein' },
    specFields: [
      num('proteinPerServingG', 'Protein per serving', 'g', 'high'),
      num('servingSizeG', 'Serving size', 'g'),
      num('servingsPerPack', 'Servings per pack', null, 'high'),
      en('flavour', 'Flavour', ['chocolate', 'vanilla', 'coffee', 'strawberry', 'unflavoured', 'other']),
      bool('vegan', 'Vegan'),
      bool('labTested', 'Lab tested'),
    ],
    scoreConfig: [sc('protein', 'Protein content', 3, 'computed'), sc('taste', 'Taste & mixability', 2),
      sc('transparency', 'Label transparency', 2), sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Multivitamin', slug: 'multivitamin', icon: 'pill', order: 2,
    goals: ['daily-nutrition', 'elderly-care'],
    valueMetric: PRICE_PER_SERVING,
    specFields: [
      num('servingsPerPack', 'Servings per pack', null, 'high'),
      en('form', 'Form', ['tablet', 'capsule', 'gummy', 'powder']),
      bool('vegan', 'Vegan'), bool('labTested', 'Lab tested'),
      num('nutrientCount', 'Nutrients included', null, 'high'),
    ],
    scoreConfig: [sc('coverage', 'Nutrient coverage', 3), sc('transparency', 'Label transparency', 2),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Omega-3 / Fish Oil', slug: 'omega-3', icon: 'fish', order: 3,
    goals: ['heart-bp', 'daily-nutrition', 'elderly-care'],
    valueMetric: PRICE_PER_SERVING,
    specFields: [
      num('epaDhaPerServingMg', 'EPA + DHA per serving', 'mg', 'high'),
      num('servingsPerPack', 'Servings per pack', null, 'high'),
      en('source', 'Source', ['fish', 'krill', 'algae']),
      bool('labTested', 'Lab tested'), bool('vegan', 'Vegan'),
    ],
    scoreConfig: [sc('potency', 'EPA/DHA potency', 3, 'computed', 'epaDhaPerServingMg'), sc('purity', 'Purity & testing', 3),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'BP Monitor', slug: 'bp-monitor', icon: 'heart-pulse', order: 4,
    goals: ['heart-bp', 'elderly-care'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('cuffSize', 'Cuff size', ['standard', 'large', 'adjustable']),
      num('memoryReadings', 'Memory readings', null, 'high'),
      bool('bluetooth', 'Bluetooth / app'),
      bool('clinicallyValidated', 'Clinically validated'),
      bool('irregularHeartbeat', 'Irregular heartbeat detection'),
      en('type', 'Type', ['upper-arm', 'wrist']),
    ],
    scoreConfig: [sc('accuracy', 'Accuracy & validation', 4), sc('easeOfUse', 'Ease of use', 2),
      sc('features', 'Features', 2, 'computed'), sc('value', 'Value for money', 2, 'computed')],
  },
  {
    name: 'Pulse Oximeter', slug: 'pulse-oximeter', icon: 'activity', order: 5,
    goals: ['heart-bp', 'elderly-care', 'sleep'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('displayType', 'Display', ['led', 'oled']),
      bool('bluetooth', 'Bluetooth / app'), bool('perfusionIndex', 'Perfusion index'),
      bool('clinicallyValidated', 'Clinically validated'),
      num('batteryHours', 'Battery life', 'hours', 'high'),
    ],
    scoreConfig: [sc('accuracy', 'Accuracy', 4), sc('easeOfUse', 'Ease of use', 2),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Thermometer', slug: 'thermometer', icon: 'thermometer', order: 6,
    goals: ['elderly-care', 'daily-nutrition'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('type', 'Type', ['infrared', 'digital', 'ear']),
      num('measureTimeSec', 'Measurement time', 's', 'low'),
      bool('memoryRecall', 'Memory recall'), bool('clinicallyValidated', 'Clinically validated'),
    ],
    scoreConfig: [sc('accuracy', 'Accuracy', 4), sc('speed', 'Speed', 2, 'computed', 'measureTimeSec'),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Glucometer', slug: 'glucometer', icon: 'droplet', order: 7,
    goals: ['elderly-care', 'weight-diet'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('sampleSizeUl', 'Sample size', 'µL', 'low'),
      num('resultTimeSec', 'Result time', 's', 'low'),
      num('memoryReadings', 'Memory readings', null, 'high'),
      bool('bluetooth', 'Bluetooth / app'),
      num('stripCostRs', 'Cost per test strip', 'Rs', 'low'),
    ],
    scoreConfig: [sc('accuracy', 'Accuracy', 4), sc('easeOfUse', 'Ease of use', 2),
      sc('stripCost', 'Ongoing strip cost', 2, 'computed'), sc('value', 'Value for money', 2, 'computed')],
  },
  {
    name: 'Smart Scale', slug: 'smart-scale', icon: 'scale', order: 8,
    goals: ['weight-diet', 'fitness-muscle'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('bodyMetrics', 'Body metrics tracked', null, 'high'),
      bool('bluetooth', 'Bluetooth / app'), bool('wifi', 'Wi-Fi'),
      num('maxWeightKg', 'Max weight', 'kg', 'high'),
      num('userProfiles', 'User profiles', null, 'high'),
    ],
    scoreConfig: [sc('accuracy', 'Accuracy', 3), sc('app', 'App quality', 3),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Dumbbells', slug: 'dumbbells', icon: 'dumbbell', order: 9,
    goals: ['fitness-muscle', 'weight-diet'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('type', 'Type', ['fixed', 'adjustable', 'hex', 'rubber-coated']),
      num('weightKg', 'Weight (pair/set)', 'kg', 'high'),
      en('material', 'Material', ['cast-iron', 'rubber', 'neoprene', 'vinyl']),
    ],
    scoreConfig: [sc('build', 'Build quality', 3), sc('grip', 'Grip & comfort', 2),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Yoga Mat', slug: 'yoga-mat', icon: 'layout', order: 10,
    goals: ['stress-mind', 'fitness-muscle', 'back-posture'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('thicknessMm', 'Thickness', 'mm'),
      en('material', 'Material', ['tpe', 'pvc', 'nbr', 'rubber', 'cork']),
      bool('antiSlip', 'Anti-slip'), bool('ecoFriendly', 'Eco-friendly'),
      num('lengthCm', 'Length', 'cm', 'high'),
    ],
    scoreConfig: [sc('grip', 'Grip', 3), sc('cushioning', 'Cushioning', 2),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Treadmill', slug: 'treadmill', icon: 'footprints', order: 11,
    goals: ['fitness-muscle', 'weight-diet', 'heart-bp'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('motorHpPeak', 'Motor (peak)', 'HP', 'high'),
      num('maxSpeedKmph', 'Max speed', 'km/h', 'high'),
      num('maxUserWeightKg', 'Max user weight', 'kg', 'high'),
      bool('foldable', 'Foldable'), bool('inclineAdjust', 'Incline'),
      en('driveType', 'Type', ['motorised', 'manual']),
    ],
    scoreConfig: [sc('build', 'Build & stability', 3), sc('motor', 'Motor performance', 2, 'computed'),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Mattress', slug: 'mattress', icon: 'bed', order: 12,
    goals: ['sleep', 'back-posture'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('type', 'Type', ['memory-foam', 'orthopaedic', 'spring', 'latex', 'hybrid']),
      en('firmness', 'Firmness', ['soft', 'medium', 'firm']),
      num('thicknessInch', 'Thickness', 'inch', 'high'),
      en('size', 'Size', ['single', 'double', 'queen', 'king']),
      num('warrantyYears', 'Warranty', 'years', 'high'),
    ],
    scoreConfig: [sc('comfort', 'Comfort', 3), sc('support', 'Support', 3),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Pillow', slug: 'pillow', icon: 'moon', order: 13,
    goals: ['sleep', 'back-posture'],
    valueMetric: { key: null, label: null },
    specFields: [
      en('type', 'Type', ['memory-foam', 'cervical', 'fibre', 'latex', 'microfibre']),
      en('firmness', 'Firmness', ['soft', 'medium', 'firm']),
      bool('washableCover', 'Washable cover'),
      en('sleepPosition', 'Best for', ['back', 'side', 'stomach', 'all']),
    ],
    scoreConfig: [sc('comfort', 'Comfort', 3), sc('support', 'Neck support', 3),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Fitness Band', slug: 'fitness-band', icon: 'watch', order: 14,
    goals: ['fitness-muscle', 'sleep', 'weight-diet'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('batteryDays', 'Battery life', 'days', 'high'),
      bool('spo2', 'SpO2'), bool('heartRate', 'Heart rate'),
      bool('sleepTracking', 'Sleep tracking'),
      en('waterResistance', 'Water resistance', ['none', 'ip67', 'ip68', '5atm']),
    ],
    scoreConfig: [sc('tracking', 'Tracking accuracy', 3), sc('battery', 'Battery', 2, 'computed'),
      sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Smartwatch', slug: 'smartwatch', icon: 'watch', order: 15,
    goals: ['fitness-muscle', 'sleep', 'heart-bp', 'stress-mind'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('batteryDays', 'Battery life', 'days', 'high'),
      bool('spo2', 'SpO2'), bool('gps', 'GPS'), bool('bluetoothCalling', 'Bluetooth calling'),
      en('waterResistance', 'Water resistance', ['none', 'ip67', 'ip68', '5atm']),
      num('displaySizeInch', 'Display size', 'inch', 'high'),
    ],
    scoreConfig: [sc('tracking', 'Health tracking', 3), sc('battery', 'Battery', 2, 'computed'),
      sc('display', 'Display', 2), sc('value', 'Value for money', 3, 'computed')],
  },
  {
    name: 'Smart Ring', slug: 'smart-ring', icon: 'circle', order: 16,
    goals: ['sleep', 'stress-mind', 'fitness-muscle'],
    valueMetric: { key: null, label: null },
    specFields: [
      num('batteryDays', 'Battery life', 'days', 'high'),
      bool('spo2', 'SpO2'), bool('sleepTracking', 'Sleep tracking'),
      bool('subscriptionRequired', 'Subscription required'),
      en('material', 'Material', ['titanium', 'steel', 'ceramic']),
    ],
    scoreConfig: [sc('tracking', 'Sleep & health tracking', 3), sc('battery', 'Battery', 2, 'computed'),
      sc('value', 'Value for money', 3, 'computed')],
  },
];

async function seed() {
  for (const c of CATEGORIES) {
    await Category.updateOne({ slug: c.slug }, { $set: { ...c, active: true } }, { upsert: true });
  }
  return CATEGORIES.length;
}

module.exports = { seed, CATEGORIES };

if (require.main === module) {
  require('dotenv').config({ quiet: true });
  const mongoose = require('mongoose');
  mongoose.connect(process.env.MONGO_URI)
    .then(seed)
    .then((n) => { console.log(`Seeded ${n} categories`); return mongoose.disconnect(); })
    .catch((e) => { console.error('Failed:', e.message); process.exit(1); });
}
