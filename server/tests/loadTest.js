/**
 * 50-client simultaneous WebSocket load & latency benchmark.
 *
 * Usage:
 *   npm run test:load
 *   (or against a running server: WS_URL=wss://your-app.onrender.com npm run test:load)
 */
import WebSocket from 'ws';
import { createTestEnvironment } from './helpers.js';

const CLIENT_COUNT = Number(process.env.CLIENTS) || 50;
const BALLS_TO_MEASURE = Number(process.env.BALLS) || 5;
const TARGET_MS = 1000;

async function runLoadTest() {
  let external = Boolean(process.env.WS_URL);
  let envCtx = null;
  let wsBaseUrl = process.env.WS_URL;

  if (!external) {
    envCtx = await createTestEnvironment({ autoStartSimulator: false });
    wsBaseUrl = envCtx.wsBaseUrl;
  }

  console.log(`\n[LoadTest] Connecting ${CLIENT_COUNT} simultaneous WebSocket clients to ${wsBaseUrl}/ws?matchId=demo&since=0 ...`);

  const clients = [];
  const latencies = []; // ms from broadcast emit -> client receive
  const seqsPerClient = new Map();

  const openPromises = Array.from({ length: CLIENT_COUNT }, (_, i) => {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=0`);
      const clientSeqs = [];
      seqsPerClient.set(i, clientSeqs);

      ws.on('message', (raw) => {
        const recvAt = Date.now();
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') {
          clientSeqs.push(msg.seq);
          const sentAt = new Date(msg.timestamp).getTime();
          if (Number.isFinite(sentAt)) {
            latencies.push(Math.max(0, recvAt - sentAt));
          }
        }
      });
      ws.once('open', () => resolve(ws));
      ws.once('error', reject);
      clients.push(ws);
    });
  });

  await Promise.all(openPromises);
  // Small pause so all replay syncs settle
  await new Promise((r) => setTimeout(r, 250));
  console.log(`[LoadTest] All ${CLIENT_COUNT} clients connected and synced.`);

  const startWall = Date.now();
  if (!external) {
    for (let b = 0; b < BALLS_TO_MEASURE; b++) {
      await envCtx.simulator.generateNextBall('demo', {
        runs: [0, 1, 2, 4, 6][b % 5],
        extras: 0,
        extraType: null,
        isWicket: false,
        isLegal: true,
      });
      await new Promise((r) => setTimeout(r, 80));
    }
    await new Promise((r) => setTimeout(r, 300));
  } else {
    console.log(`[LoadTest] Waiting up to 20s for ${BALLS_TO_MEASURE} live balls from external server...`);
    await new Promise((r) => setTimeout(r, BALLS_TO_MEASURE * 3500));
  }
  const totalWall = Date.now() - startWall;

  // Verify delivery completeness and latency stats
  let completeClients = 0;
  let duplicateCount = 0;
  for (const seqs of seqsPerClient.values()) {
    const unique = new Set(seqs);
    duplicateCount += seqs.length - unique.size;
    if (seqs.length >= BALLS_TO_MEASURE) completeClients += 1;
  }

  latencies.sort((a, b) => a - b);
  const minMs = latencies[0] ?? 0;
  const maxMs = latencies[latencies.length - 1] ?? 0;
  const avgMs = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
  const p95Ms = latencies.length ? latencies[Math.floor(latencies.length * 0.95)] : 0;
  const p99Ms = latencies.length ? latencies[Math.floor(latencies.length * 0.99)] : 0;

  console.log('\n========== LOAD TEST RESULTS ==========');
  console.log(`Connected clients:    ${CLIENT_COUNT}`);
  console.log(`Complete deliveries:  ${completeClients}/${CLIENT_COUNT} clients received >= ${BALLS_TO_MEASURE} balls`);
  console.log(`Total messages recvd: ${latencies.length}`);
  console.log(`Duplicate events:     ${duplicateCount}`);
  console.log(`Total test window:    ${totalWall}ms`);
  console.log(`Latency min / avg:    ${minMs}ms / ${avgMs}ms`);
  console.log(`Latency p95 / p99:    ${p95Ms}ms / ${p99Ms}ms`);
  console.log(`Latency max:          ${maxMs}ms`);
  console.log(`Target (< ${TARGET_MS}ms):     ${p99Ms < TARGET_MS ? 'PASS' : 'FAIL'}`);
  console.log('=======================================\n');

  for (const ws of clients) {
    ws.close();
  }
  if (envCtx) {
    await envCtx.cleanup();
  }

  if (completeClients < CLIENT_COUNT || duplicateCount > 0 || p99Ms >= TARGET_MS) {
    process.exit(1);
  }
}

runLoadTest().catch((err) => {
  console.error('[LoadTest] Error:', err);
  process.exit(1);
});
