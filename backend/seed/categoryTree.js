// The Sanavia category tree as data (spec FR-40/FR-41, design W8), from docs/specs/sanavia/category-tiers.md.
// Groups are the top level; products belong to types only.
//
// Slugs are permanent URLs (/c/<slug>): never change one here once it has shipped.
// `existing: true` marks the 16 v1 types (scripts/seedCategories.js). The seed only re-parents them;
// their name, intro, specFields and scoreConfig are never touched.
//
// Duplicates in category-tiers.md are merged into one type:
//   "Calcium + D3" (Joint & bone)          → Calcium (Minerals)
//   "Magnesium Glycinate" (Sleep & calm)   → Magnesium (Minerals)
//   "Iron & Folate" (Women's nutrition)    → Iron (Minerals)
//   "Ice Packs" (Recovery)                 → Hot & Cold Packs (Home Health Devices)
// Tier 2 groups are created without types (types later, FR-41).

const t = (slug, name, existing = false) => (existing ? { slug, name, existing: true } : { slug, name });

const TREE = [
  // ---------------- Tier 1: indexed ----------------
  {
    slug: 'supplements-nutrition', name: 'Supplements & Nutrition', tier: 1, icon: 'pill',
    intro: 'Protein, vitamins, minerals, sports nutrition and everyday health foods, compared by label facts and price per serving.',
    types: [
      // Protein
      t('protein', 'Protein Powder', true), t('mass-gainer', 'Mass Gainer'), t('protein-bars', 'Protein Bars'),
      t('ready-to-drink-protein', 'Ready-to-drink Protein'),
      // Sports nutrition
      t('creatine', 'Creatine'), t('pre-workout', 'Pre-Workout'), t('bcaa-eaa', 'BCAA / EAA'), t('glutamine', 'Glutamine'),
      t('beta-alanine', 'Beta-Alanine'), t('citrulline', 'Citrulline'), t('electrolytes', 'Electrolytes & Hydration'),
      t('energy-gels', 'Energy Gels'),
      // Vitamins
      t('multivitamin', 'Multivitamin', true), t('vitamin-d3', 'Vitamin D3 / D3+K2'), t('vitamin-b12', 'Vitamin B12 / B-Complex'),
      t('vitamin-c', 'Vitamin C'), t('vitamin-e', 'Vitamin E'), t('biotin', 'Biotin'),
      // Minerals (Calcium includes Calcium + D3; Magnesium includes glycinate; Iron includes Iron & Folate)
      t('magnesium', 'Magnesium'), t('zinc', 'Zinc'), t('calcium', 'Calcium'), t('iron', 'Iron'),
      t('selenium', 'Selenium'), t('potassium', 'Potassium'),
      // Fatty acids
      t('omega-3', 'Omega-3 / Fish Oil', true), t('krill-oil', 'Krill Oil'), t('vegan-omega', 'Vegan Omega'),
      t('evening-primrose-oil', 'Evening Primrose Oil'),
      // Gut health
      t('probiotics', 'Probiotics'), t('prebiotic-fibre', 'Prebiotic Fibre & Psyllium'), t('digestive-enzymes', 'Digestive Enzymes'),
      // Joint & bone
      t('glucosamine-chondroitin', 'Glucosamine / Chondroitin'), t('collagen', 'Collagen'),
      // Plain botanicals & superfoods
      t('ashwagandha', 'Ashwagandha'), t('curcumin', 'Curcumin / Turmeric'), t('spirulina', 'Spirulina'), t('moringa', 'Moringa'),
      t('wheatgrass', 'Wheatgrass'), t('green-tea-extract', 'Green Tea Extract'), t('mushroom-extracts', 'Mushroom Extracts'),
      t('coq10', 'CoQ10'),
      // Sleep & calm (non-drug)
      t('melatonin', 'Melatonin'), t('l-theanine', 'L-Theanine'),
      // Women's nutrition
      t('womens-multivitamin', "Women's Multivitamin"), t('cranberry', 'Cranberry'),
      // Healthy food
      t('peanut-butter', 'Peanut Butter'), t('oats-muesli', 'Oats & Muesli'), t('millets', 'Millets'),
      t('seeds-dry-fruits', 'Seeds & Dry Fruits'), t('sugar-substitutes', 'Sugar Substitutes'), t('health-drinks', 'Health Drinks'),
    ],
  },
  {
    slug: 'home-health-devices', name: 'Home Health Devices', tier: 1, icon: 'heart-pulse',
    intro: 'Monitors, respiratory devices, supports and first-aid supplies for use at home, compared by specs and validation.',
    types: [
      // Monitoring
      t('bp-monitor', 'BP Monitor', true), t('pulse-oximeter', 'Pulse Oximeter', true), t('thermometer', 'Thermometer', true),
      t('glucometer', 'Glucometer', true), t('smart-scale', 'Smart Scale', true), t('ecg-monitor', 'ECG Monitor'),
      t('body-composition-analyser', 'Body Composition Analyser'),
      // Respiratory
      t('nebulizer', 'Nebulizer'), t('steam-inhaler', 'Steam Inhaler / Vaporizer'), t('peak-flow-meter', 'Peak Flow Meter'),
      // Pain & heat therapy (Hot & Cold Packs includes Ice Packs)
      t('heating-pad', 'Heating Pad'), t('hot-water-bag', 'Hot Water Bag'), t('hot-cold-packs', 'Hot & Cold Packs'),
      // Supports & mobility
      t('orthopaedic-supports', 'Knee, Back, Wrist & Ankle Supports'), t('cervical-collar', 'Cervical Collar'),
      t('walking-stick', 'Walking Stick'), t('walker', 'Walker'), t('wheelchair', 'Wheelchair'),
      // First aid & care
      t('first-aid-kit', 'First-Aid Kit'), t('bandages-dressings', 'Bandages & Dressings'), t('pill-organiser', 'Pill Organiser'),
      t('adult-incontinence-care', 'Adult Incontinence Care'),
      // Hearing & vision
      t('hearing-amplifiers', 'Hearing Amplifiers'), t('reading-glasses', 'Reading Glasses'), t('blue-light-glasses', 'Blue-Light Glasses'),
    ],
  },
  {
    slug: 'fitness-equipment', name: 'Fitness Equipment', tier: 1, icon: 'dumbbell',
    intro: 'Strength, cardio and mobility equipment for home workouts, compared by build, specs and price.',
    types: [
      // Strength
      t('dumbbells', 'Dumbbells', true), t('kettlebells', 'Kettlebells'), t('barbells-plates', 'Barbells & Plates'),
      t('weight-bench', 'Weight Bench'), t('pull-up-bar', 'Pull-up Bar'), t('home-gym', 'Home Gym'),
      // Cardio
      t('treadmill', 'Treadmill', true), t('exercise-bike', 'Exercise Bike'), t('elliptical', 'Elliptical'),
      t('rowing-machine', 'Rowing Machine'), t('skipping-rope', 'Skipping Rope'), t('stepper', 'Stepper'),
      // Mobility & yoga
      t('yoga-mat', 'Yoga Mat', true), t('yoga-blocks-straps', 'Yoga Blocks & Straps'), t('resistance-bands', 'Resistance Bands'),
      t('foam-roller', 'Foam Roller'), t('ab-roller', 'Ab Roller'), t('balance-board', 'Balance Board'),
      // Gym accessories
      t('lifting-gloves-belts', 'Lifting Gloves & Belts'), t('shakers-bottles', 'Shakers & Bottles'), t('hand-grippers', 'Hand Grippers'),
    ],
  },
  {
    slug: 'wearables-trackers', name: 'Wearables & Trackers', tier: 1, icon: 'watch',
    intro: 'Smartwatches, bands, rings and sensors that track activity, heart rate and sleep, compared by sensors and battery life.',
    types: [
      t('smartwatch', 'Smartwatch', true), t('fitness-band', 'Fitness Band', true), t('smart-ring', 'Smart Ring', true),
      t('heart-rate-chest-strap', 'Heart-Rate Chest Strap'), t('continuous-glucose-monitor', 'Continuous Glucose Monitor'),
    ],
  },
  {
    slug: 'sleep', name: 'Sleep', tier: 1, icon: 'moon',
    intro: 'Mattresses, pillows and sleep accessories, compared by materials, firmness, trial period and price.',
    types: [
      t('mattress', 'Mattress', true), t('pillow', 'Pillow', true), t('mattress-topper', 'Mattress Topper'),
      t('mattress-protector', 'Mattress Protector'),
      t('earplugs', 'Earplugs'), t('eye-masks', 'Eye Masks'), t('white-noise-machines', 'White-Noise Machines'),
      t('weighted-blankets', 'Weighted Blankets'),
    ],
  },
  {
    slug: 'recovery-massage', name: 'Recovery & Massage', tier: 1, icon: 'hand',
    intro: 'Massagers and recovery gear for after workouts and long days, compared by modes, power and battery.',
    types: [
      t('massage-gun', 'Massage Gun'), t('neck-shoulder-massager', 'Neck & Shoulder Massager'), t('foot-massager', 'Foot Massager'),
      t('eye-massager', 'Eye Massager'), t('massage-chair', 'Massage Chair'), t('acupressure-mat', 'Acupressure Mat'),
      t('compression-sleeves', 'Compression Sleeves'), t('muscle-rollers', 'Muscle Rollers'),
    ],
  },
  {
    slug: 'ergonomics-posture', name: 'Ergonomics & Posture', tier: 1, icon: 'armchair',
    intro: 'Chairs, desks, cushions and insoles for work and daily posture, compared by adjustability and materials.',
    types: [
      t('ergonomic-chair', 'Ergonomic Chair'), t('lumbar-cushion', 'Lumbar Cushion'), t('seat-cushion', 'Seat Cushion'),
      t('standing-desk', 'Standing Desk'), t('laptop-stand', 'Laptop Stand'), t('footrest', 'Footrest'),
      t('posture-corrector', 'Posture Corrector'), t('orthopaedic-insoles', 'Orthopaedic Insoles'),
      t('orthopaedic-footwear', 'Orthopaedic Footwear'),
    ],
  },
  {
    slug: 'healthy-home', name: 'Healthy Home', tier: 1, icon: 'house',
    intro: 'Air and water purifiers, humidifiers and monitors, compared by tested ratings, filter costs and coverage.',
    types: [
      t('air-purifier', 'Air Purifier'), t('air-quality-monitor', 'Air-Quality Monitor'), t('humidifier', 'Humidifier'),
      t('dehumidifier', 'Dehumidifier'), t('water-purifier', 'Water Purifier'), t('water-filter-bottles', 'Water Filter Bottles'),
    ],
  },
  {
    slug: 'personal-health-care', name: 'Personal Health Care', tier: 1, icon: 'sparkles',
    intro: 'Oral, sun, foot, eye and travel care essentials, compared by specs, ingredients and price.',
    types: [
      t('electric-toothbrush', 'Electric Toothbrush'), t('water-flosser', 'Water Flosser'), t('tongue-cleaner', 'Tongue Cleaner'),
      t('sunscreen', 'Sunscreen'),
      t('heel-pads', 'Heel Pads'), t('corn-caps', 'Corn Caps'), t('diabetic-socks', 'Diabetic Socks'),
      t('contact-lens-solution', 'Contact Lens Solution'), t('lubricating-eye-drops', 'Lubricating Eye Drops'),
      t('mosquito-repellents', 'Mosquito Repellents'), t('motion-sickness-bands', 'Motion-Sickness Bands'),
    ],
  },
  {
    slug: 'womens-health', name: "Women's Health", tier: 1, icon: 'flower',
    intro: 'Menstrual care products, compared by material, capacity, sizes and price per use.',
    types: [
      t('menstrual-cups', 'Menstrual Cups'), t('period-underwear', 'Period Underwear'), t('sanitary-pads', 'Sanitary Pads'),
      t('tampons', 'Tampons'), t('heat-patches', 'Heat Patches'),
    ],
  },
  {
    slug: 'mental-wellbeing', name: 'Mental Wellbeing', tier: 1, icon: 'brain',
    intro: 'Meditation cushions, light-therapy lamps and diffusers, compared by specs and build.',
    types: [
      t('meditation-cushions', 'Meditation Cushions'), t('light-therapy-lamps', 'Light-Therapy Lamps'),
      t('aromatherapy-diffusers', 'Aromatherapy Diffusers'),
    ],
  },

  // ---------------- Tier 2: on site, noindex, labelled sections (types later) ----------------
  { slug: 'weight-management', name: 'Weight Management', tier: 2, types: [] },
  { slug: 'mens-vitality', name: "Men's Vitality", tier: 2, types: [] },
  { slug: 'condition-specific-wellness', name: 'Condition-Specific Wellness', tier: 2, types: [] },
  { slug: 'ayurvedic-traditional', name: 'Ayurvedic & Traditional Medicines', tier: 2, types: [] },
  { slug: 'otc-medicines', name: 'OTC Medicines & Remedies', tier: 2, types: [] },
  { slug: 'home-test-kits', name: 'Home Test Kits', tier: 2, types: [] },
  { slug: 'pregnancy-new-mothers', name: 'Pregnancy & New Mothers', tier: 2, types: [] },
  { slug: 'kids-health', name: "Kids' Health", tier: 2, types: [] },
  { slug: 'sexual-wellness', name: 'Sexual Wellness', tier: 2, types: [] },
  { slug: 'hair-skin-nails', name: 'Hair, Skin & Nails', tier: 2, types: [] },
  { slug: 'cbd-hemp', name: 'CBD & Hemp', tier: 2, types: [] },
];

module.exports = { TREE };
