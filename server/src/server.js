import http from 'http';
import { env, assertProdEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { seedAll } from './utils/seed.js';
import { createApp } from './app.js';
import { createMatchWebSocketServer } from './websocket/wsServer.js';
import { createBallSimulator } from './simulator/ballSimulator.js';
import { getAIStatus } from './services/aiService.js';

export async function startServer({ mongoUri = env.MONGODB_URI, port = env.PORT, autoStartSimulator = env.AUTO_START_SIMULATOR } = {}) {
  assertProdEnv();
  await connectDB(mongoUri);
  await seedAll();

  const app = createApp();
  const server = http.createServer(app);

  const wsServer = createMatchWebSocketServer(server);
  await wsServer.initRedis();

  const simulator = createBallSimulator(wsServer);
  app.locals.wsServer = wsServer;
  app.locals.simulator = simulator;

  await new Promise((resolve) => {
    server.listen(port, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;

  if (autoStartSimulator) {
    simulator.start('demo', env.SIMULATOR_INTERVAL_MS);
  }

  const aiStatus = getAIStatus();
  console.log('===============================================');
  console.log(` Krikbuzz Live Server running on port ${actualPort}`);
  console.log(` REST API:  http://localhost:${actualPort}/api/health`);
  console.log(` WebSocket: ws://localhost:${actualPort}/ws?matchId=demo&since=0`);
  console.log(` AI Mode:   ${aiStatus.mode} (${aiStatus.model})`);
  console.log(` Simulator: ${autoStartSimulator ? `running every ${env.SIMULATOR_INTERVAL_MS}ms` : 'paused'}`);
  console.log('===============================================');

  const shutdown = async () => {
    simulator.stopAll();
    await wsServer.close();
    await new Promise((resolve) => server.close(() => resolve()));
    await disconnectDB();
  };

  return { app, server, wsServer, simulator, port: actualPort, shutdown };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/server.js');

if (isDirectRun) {
  let instance;
  startServer()
    .then((res) => {
      instance = res;
    })
    .catch((err) => {
      console.error('[Server] Fatal startup error:', err.message);
      process.exit(1);
    });

  const handleSignal = async (signal) => {
    console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);
    if (instance) {
      await instance.shutdown();
    }
    process.exit(0);
  };

  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('SIGTERM', () => handleSignal('SIGTERM'));
}
