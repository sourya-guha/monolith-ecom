const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

async function setup() {
  // Slow Windows machines can take >10 s (the default) to start mongod.
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongod.getUri());
}

async function clear() {
  const { collections } = mongoose.connection;
  for (const k of Object.keys(collections)) await collections[k].deleteMany({});
}

async function teardown() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

module.exports = { setup, clear, teardown };
