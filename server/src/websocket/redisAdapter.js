/**
 * Optional Redis Pub/Sub adapter for horizontal WebSocket scaling (2+ Node instances).
 *
 * When REDIS_URL is not set (default), the server runs in single-instance mode with
 * zero Redis dependency. To enable multi-instance fan-out:
 *   1. npm install ioredis
 *   2. Set REDIS_URL=redis://... on every backend instance
 *   3. Incoming events published on one instance are fanned out via Redis channel
 *      `krikbuzz:match-events` to all instances, which then broadcast to their local WS clients.
 */
import crypto from 'crypto';

const CHANNEL = 'krikbuzz:match-events';

export async function createRedisAdapter(redisUrl, onRemoteEvent) {
  if (!redisUrl) {
    return {
      enabled: false,
      publish: async () => {},
      close: async () => {},
    };
  }

  const instanceId = crypto.randomUUID();
  let Redis;
  try {
    ({ default: Redis } = await import('ioredis'));
  } catch {
    console.warn(
      '[RedisAdapter] REDIS_URL is set, but "ioredis" is not installed. Falling back to single-instance mode.'
    );
    return {
      enabled: false,
      publish: async () => {},
      close: async () => {},
    };
  }

  const pub = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
  const sub = new Redis(redisUrl, { maxRetriesPerRequest: 2 });

  await sub.subscribe(CHANNEL);
  sub.on('message', (channel, raw) => {
    if (channel !== CHANNEL) return;
    try {
      const envelope = JSON.parse(raw);
      if (envelope.instanceId === instanceId) return;
      onRemoteEvent(envelope.matchId, envelope.payload);
    } catch {
      // Ignore malformed pub/sub message
    }
  });

  console.log('[RedisAdapter] Connected and subscribed to', CHANNEL);

  return {
    enabled: true,
    publish: async (matchId, payload) => {
      try {
        await pub.publish(CHANNEL, JSON.stringify({ instanceId, matchId, payload }));
      } catch (err) {
        console.warn('[RedisAdapter] Publish failed:', err.message);
      }
    },
    close: async () => {
      await Promise.allSettled([sub.quit(), pub.quit()]);
    },
  };
}
