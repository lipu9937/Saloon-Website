const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('./env');

let embedded = null;

async function startEmbedded() {
  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = require('mongodb-memory-server'));
  } catch {
    throw new Error('No MongoDB found. Install MongoDB, or run `npm install` in the server folder to enable the built-in database.');
  }
  const dbPath = path.join(__dirname, '..', '..', '.data', 'mongo'); // persisted between runs
  fs.mkdirSync(dbPath, { recursive: true });
  try {
    embedded = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
  } catch (e) {
    throw new Error(
      `Could not start the built-in database (${e.message.split('\n')[0]}).\n` +
      'Fix: install MongoDB, or start it with Docker:  docker run -d --name salon-mongo -p 27017:27017 mongo:7\n' +
      'or use a free MongoDB Atlas cluster and set MONGODB_URI in server/.env.'
    );
  }
  const stop = () => embedded && embedded.stop({ doCleanup: false }).catch(() => {});
  ['SIGINT', 'SIGTERM'].forEach((sig) => process.once(sig, async () => { await stop(); process.exit(0); }));
  process.once('SIGUSR2', async () => { await stop(); process.kill(process.pid, 'SIGUSR2'); }); // nodemon restart
  return embedded.getUri('salon_spa');
}

async function connectDb() {
  mongoose.set('strictQuery', true);

  // 1. An explicit MONGODB_URI is always used as-is.
  if (env.mongoUriExplicit) {
    try {
      await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
    } catch (e) {
      throw new Error(`Could not connect to MongoDB using MONGODB_URI: ${e.message}\nCheck the address, or remove MONGODB_URI from server/.env to use the built-in database.`);
    }
    console.log('MongoDB connected');
    return;
  }

  // 2. A MongoDB already running on this computer.
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 2000 });
    console.log('MongoDB connected (local server)');
    return;
  } catch {
    await mongoose.disconnect().catch(() => {});
  }

  // 3. Development fallback: built-in database stored in server/.data
  if (env.nodeEnv === 'production') throw new Error('MongoDB is required in production. Set MONGODB_URI.');
  console.log('No MongoDB found on this computer. Starting the built-in database.');
  console.log('The first run downloads MongoDB (about 1 to 2 minutes). Later runs start in seconds.');
  const uri = await startEmbedded();
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log('Built-in database ready (data is kept in server/.data)');
}

module.exports = { connectDb };
