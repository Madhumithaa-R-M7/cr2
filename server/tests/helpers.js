import { MongoMemoryServer } from 'mongodb-memory-server';
import { startServer } from '../src/server.js';
import { env } from '../src/config/env.js';

export const TEST_ADMIN = {
  email: 'admin@test.krikbuzz.live',
  password: 'AdminStrongPassword!99',
  name: 'Test Admin',
};

export async function createTestEnvironment({ autoStartSimulator = false } = {}) {
  env.ADMIN_EMAIL = TEST_ADMIN.email;
  env.ADMIN_PASSWORD = TEST_ADMIN.password;
  env.ADMIN_NAME = TEST_ADMIN.name;
  env.GEMINI_API_KEY = ''; // Test deterministic/fallback paths cleanly
  env.NODE_ENV = 'test';

  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('krikbuzz_test');

  const serverInstance = await startServer({
    mongoUri: uri,
    port: 0, // Random available port
    autoStartSimulator,
  });

  const baseUrl = `http://127.0.0.1:${serverInstance.port}`;
  const wsBaseUrl = `ws://127.0.0.1:${serverInstance.port}`;

  const cleanup = async () => {
    await serverInstance.shutdown();
    await mongod.stop();
  };

  return {
    ...serverInstance,
    baseUrl,
    wsBaseUrl,
    cleanup,
  };
}
