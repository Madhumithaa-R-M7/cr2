import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createTestEnvironment } from './helpers.js';

let envCtx;

before(async () => {
  envCtx = await createTestEnvironment({ autoStartSimulator: false });
});

after(async () => {
  await envCtx.cleanup();
});

function connectWS(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const received = [];
    ws.on('message', (raw) => {
      received.push(JSON.parse(raw.toString()));
    });
    ws.once('open', () => resolve({ ws, received }));
    ws.once('error', reject);
  });
}

function waitForCount(received, type, expectedCount, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      const matching = received.filter((m) => m.type === type);
      if (matching.length >= expectedCount) return resolve(matching);
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Timed out waiting for ${expectedCount} "${type}" events (got ${matching.length})`));
      }
      setTimeout(check, 20);
    };
    check();
  });
}

describe('Native WebSocket /ws?matchId=demo&since=<seq>', () => {
  test('Broadcasts live balls with strictly increasing sequence numbers to multiple clients', async () => {
    const c1 = await connectWS(`${envCtx.wsBaseUrl}/ws?matchId=demo&since=0`);
    const c2 = await connectWS(`${envCtx.wsBaseUrl}/ws?matchId=demo&since=0`);

    await waitForCount(c1.received, 'synced', 1);
    await waitForCount(c2.received, 'synced', 1);

    await envCtx.simulator.generateNextBall('demo', { runs: 1, extras: 0, extraType: null, isWicket: false, isLegal: true });
    await envCtx.simulator.generateNextBall('demo', { runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true });
    await envCtx.simulator.generateNextBall('demo', { runs: 6, extras: 0, extraType: null, isWicket: false, isLegal: true });

    const b1 = await waitForCount(c1.received, 'ball', 3);
    const b2 = await waitForCount(c2.received, 'ball', 3);

    assert.deepEqual(b1.map((b) => b.seq), [1, 2, 3]);
    assert.deepEqual(b2.map((b) => b.seq), [1, 2, 3]);
    assert.equal(b1[0].matchId, 'demo');
    assert.ok(b1[0].timestamp);

    c1.ws.close();
    c2.ws.close();
  });

  test('Disconnect + generate balls + reconnect with since=<lastSeq> replays every missed ball with zero gaps or duplicates', async () => {
    const c1 = await connectWS(`${envCtx.wsBaseUrl}/ws?matchId=demo&since=0`);
    const initial = await waitForCount(c1.received, 'ball', 3);
    const lastSeqBeforeDisconnect = initial[initial.length - 1].seq;
    assert.equal(lastSeqBeforeDisconnect, 3);
    c1.ws.close();

    // Generate 5 balls while client is disconnected
    for (let i = 0; i < 5; i++) {
      await envCtx.simulator.generateNextBall('demo', {
        runs: i % 4,
        extras: 0,
        extraType: null,
        isWicket: false,
        isLegal: true,
      });
    }

    // Reconnect using since=3 and also generate 2 more live balls immediately
    const c2 = await connectWS(`${envCtx.wsBaseUrl}/ws?matchId=demo&since=${lastSeqBeforeDisconnect}`);
    const pLive1 = envCtx.simulator.generateNextBall('demo', {
      runs: 2, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });
    const pLive2 = envCtx.simulator.generateNextBall('demo', {
      runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });
    await pLive1;
    await pLive2;

    const replayedAndLive = await waitForCount(c2.received, 'ball', 7);
    const seqs = replayedAndLive.map((b) => b.seq);
    assert.deepEqual(seqs, [4, 5, 6, 7, 8, 9, 10]);

    // Check zero duplicates
    assert.equal(new Set(seqs).size, seqs.length);
    c2.ws.close();
  });

  test('Handles malformed client messages safely without disconnecting', async () => {
    const c = await connectWS(`${envCtx.wsBaseUrl}/ws?matchId=demo&since=10`);
    await waitForCount(c.received, 'synced', 1);

    c.ws.send('not-valid-json{{{');
    const errs = await waitForCount(c.received, 'error', 1);
    assert.ok(errs[0].error);

    c.ws.send(JSON.stringify({ type: 'ping' }));
    const pongs = await waitForCount(c.received, 'pong', 1);
    assert.ok(pongs[0].ts);

    c.ws.close();
  });
});
