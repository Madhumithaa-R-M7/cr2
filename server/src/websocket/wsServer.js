import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { createRedisAdapter } from './redisAdapter.js';
import { env } from '../config/env.js';

const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure guard for slow clients
const HEARTBEAT_INTERVAL_MS = 30000;
const REPLAY_BATCH_SIZE = 500;

/**
 * Native WebSocket server implementing:
 *   ws://<host>/ws?matchId=<id>&since=<seq>
 *
 * Guarantees reliable ordered replay with zero missed or duplicated ball events:
 *   1. Validate matchId and since query parameters.
 *   2. Register client in match group in `replaying` state with a per-connection buffer.
 *   3. Stream historical balls from MongoDB where seq > since in ascending order.
 *   4. Drain buffered live ball events where seq > lastSentSeq (deduplicated).
 *   5. Switch atomically to `live` state for instant low-latency broadcasts.
 */
export function createMatchWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map(); // matchId -> Set<clientState>
  let redisAdapter = {
    enabled: false,
    publish: async () => {},
    close: async () => {},
  };

  const getRoom = (matchId) => {
    if (!rooms.has(matchId)) {
      rooms.set(matchId, new Set());
    }
    return rooms.get(matchId);
  };

  const safeSend = (client, serialized) => {
    const { ws } = client;
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Drop/close slow client so it can reconnect cleanly with ?since=<lastSeq>
      try {
        ws.close(1013, 'Slow consumer - reconnect to replay missed events');
      } catch {
        ws.terminate();
      }
      return false;
    }
    try {
      ws.send(serialized);
      return true;
    } catch {
      return false;
    }
  };

  const deliverToClient = (client, payload, serialized) => {
    if (payload.type === 'ball') {
      const seq = Number(payload.seq);
      if (!Number.isFinite(seq)) return;

      if (client.state === 'replaying') {
        client.liveBuffer.push(payload);
        return;
      }

      if (seq <= client.lastSentSeq) {
        return; // Deduplicate
      }
      if (safeSend(client, serialized)) {
        client.lastSentSeq = seq;
      }
      return;
    }

    // Non-ball events (chat, commentary, leaderboard, match_reset, etc.)
    if (client.state === 'replaying') {
      client.metaBuffer.push(serialized);
      return;
    }
    safeSend(client, serialized);
  };

  const broadcastLocal = (matchId, payload) => {
    const room = rooms.get(matchId);
    if (!room || room.size === 0) return;

    const serialized = JSON.stringify(payload);
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        room.delete(client);
        continue;
      }
      deliverToClient(client, payload, serialized);
    }
  };

  const broadcast = (matchId, payload) => {
    broadcastLocal(matchId, payload);
    if (redisAdapter.enabled) {
      redisAdapter.publish(matchId, payload);
    }
  };

  const removeClient = (client) => {
    const room = rooms.get(client.matchId);
    if (room) {
      room.delete(client);
      if (room.size === 0) {
        rooms.delete(client.matchId);
      }
    }
  };

  const replayAndAttach = async (client) => {
    try {
      let cursor = client.lastSentSeq;

      // Stream all historical balls with seq > since in ascending order
      while (client.ws.readyState === WebSocket.OPEN) {
        const historical = await Ball.find({
          matchId: client.matchId,
          seq: { $gt: cursor },
        })
          .sort({ seq: 1 })
          .limit(REPLAY_BATCH_SIZE)
          .lean();

        if (historical.length === 0) break;

        for (const ball of historical) {
          if (client.ws.readyState !== WebSocket.OPEN) return;
          if (ball.seq <= client.lastSentSeq) continue;

          const eventPayload = {
            type: 'ball',
            seq: ball.seq,
            matchId: ball.matchId,
            edition: ball.edition,
            innings: ball.innings,
            over: ball.over,
            ball: ball.ball,
            displayOver: ball.displayOver,
            batter: ball.batter,
            nonStriker: ball.nonStriker,
            bowler: ball.bowler,
            runs: ball.runs,
            extras: ball.extras,
            extraType: ball.extraType,
            isWicket: ball.isWicket,
            wicketType: ball.wicketType,
            dismissedPlayer: ball.dismissedPlayer,
            isLegal: ball.isLegal,
            commentary: ball.commentary,
            commentarySource: ball.commentarySource,
            timestamp:
              ball.timestamp instanceof Date
                ? ball.timestamp.toISOString()
                : new Date(ball.timestamp).toISOString(),
          };

          if (safeSend(client, JSON.stringify(eventPayload))) {
            client.lastSentSeq = ball.seq;
          } else {
            return;
          }
          cursor = ball.seq;
        }

        if (historical.length < REPLAY_BATCH_SIZE) break;
      }

      // Drain buffered live ball events that occurred during DB replay, deduplicated
      while (client.liveBuffer.length > 0 && client.ws.readyState === WebSocket.OPEN) {
        const batch = client.liveBuffer.splice(0, client.liveBuffer.length);
        batch.sort((a, b) => a.seq - b.seq);
        for (const event of batch) {
          if (event.seq <= client.lastSentSeq) continue;
          if (safeSend(client, JSON.stringify(event))) {
            client.lastSentSeq = event.seq;
          } else {
            return;
          }
        }
      }

      // Transition to live delivery
      client.state = 'live';

      // Flush buffered chat/meta events
      while (client.metaBuffer.length > 0 && client.ws.readyState === WebSocket.OPEN) {
        const raw = client.metaBuffer.shift();
        safeSend(client, raw);
      }

      // Notify client that replay is synced
      if (client.ws.readyState === WebSocket.OPEN) {
        safeSend(
          client,
          JSON.stringify({
            type: 'synced',
            matchId: client.matchId,
            lastSeq: client.lastSentSeq,
          })
        );
      }
    } catch (err) {
      console.error('[WS] Replay error:', err.message);
      try {
        client.ws.close(1011, 'Replay failed');
      } catch {
        // ignore
      }
    }
  };

  // Handle HTTP Upgrade strictly for /ws path
  httpServer.on('upgrade', async (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      const matchId = (url.searchParams.get('matchId') || '').trim();
      const sinceRaw = url.searchParams.get('since') ?? '0';
      const since = Number(sinceRaw);

      if (!matchId || matchId.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(matchId)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\nInvalid matchId');
        socket.destroy();
        return;
      }

      if (!Number.isInteger(since) || since < 0) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\nInvalid since sequence');
        socket.destroy();
        return;
      }

      const exists = await Match.exists({ matchId });
      if (!exists) {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\nMatch not found');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, { matchId, since });
      });
    } catch {
      socket.write('HTTP/1.1 500 Internal Server Error\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws, { matchId, since }) => {
    const client = {
      ws,
      matchId,
      lastSentSeq: since,
      state: 'replaying',
      liveBuffer: [],
      metaBuffer: [],
      isAlive: true,
    };

    getRoom(matchId).add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      // Handle malformed client messages safely
      try {
        const msg = JSON.parse(data.toString());
        if (msg && msg.type === 'ping') {
          safeSend(client, JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        safeSend(client, JSON.stringify({ type: 'error', error: 'Malformed message ignored.' }));
      }
    });

    ws.on('close', () => {
      removeClient(client);
    });

    ws.on('error', () => {
      removeClient(client);
    });

    // Begin ordered historical replay + live buffer drain
    replayAndAttach(client);
  });

  // Heartbeat ping/pong to prune dead connections
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          room.delete(client);
          try {
            client.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          room.delete(client);
        }
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  const initRedis = async () => {
    redisAdapter = await createRedisAdapter(env.REDIS_URL, (matchId, payload) => {
      broadcastLocal(matchId, payload);
    });
  };

  const getConnectedCount = (matchId = null) => {
    if (matchId) {
      return rooms.get(matchId)?.size || 0;
    }
    let total = 0;
    for (const room of rooms.values()) {
      total += room.size;
    }
    return total;
  };

  const close = async () => {
    clearInterval(heartbeat);
    await redisAdapter.close();
    for (const room of rooms.values()) {
      for (const client of room) {
        try {
          client.ws.close(1001, 'Server shutting down');
        } catch {
          client.ws.terminate();
        }
      }
      room.clear();
    }
    await new Promise((resolve) => wss.close(() => resolve()));
  };

  return {
    wss,
    broadcast,
    initRedis,
    getConnectedCount,
    close,
  };
}
