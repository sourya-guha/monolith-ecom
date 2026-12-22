// Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/createAdmin.js
// Creates (or resets the password of) the single admin account.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in the environment.');
  }
  await mongoose.connect(process.env.MONGO_URI);
  let user = await User.findOne({ email });
  if (user) {
    user.password = password; // re-hashed by the pre-save hook
    user.role = 'admin';
  } else {
    user = new User({ name: 'Admin', email, password, role: 'admin' });
  }
  await user.save();
  console.log(`Admin ready: ${email}`);
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
