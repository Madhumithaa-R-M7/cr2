/**
 * Convenience local runner using an ephemeral in-memory MongoDB instance
 * for previewing the full stack without setting up MongoDB Atlas first.
 * Production (`npm start`) ALWAYS uses MONGODB_URI from environment variables.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startServer } from './server.js';
import { env } from './config/env.js';

// Seed a dev-only admin account if not supplied via env
if (!process.env.ADMIN_EMAIL) {
  env.ADMIN_EMAIL = 'admin@krikbuzz.live';
  env.ADMIN_PASSWORD = 'AdminPassword123!';
  env.ADMIN_NAME = 'Match Admin';
}

const mongod = await MongoMemoryServer.create();
const uri = mongod.getUri('krikbuzz');
console.log('[dev:local] Started local in-memory MongoDB at', uri);
console.log(`[dev:local] Dev Admin credentials -> email: ${env.ADMIN_EMAIL} | password: ${env.ADMIN_PASSWORD}`);

const instance = await startServer({ mongoUri: uri, port: env.PORT, autoStartSimulator: true });

const handleSignal = async (signal) => {
  console.log(`\n[dev:local] Received ${signal}, stopping...`);
  await instance.shutdown();
  await mongod.stop();
  process.exit(0);
};

process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));
