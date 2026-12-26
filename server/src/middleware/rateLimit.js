/**
 * Lightweight in-memory sliding-window rate limiter.
 * Supports per-user keys (authenticated) and per-IP keys (general endpoints).
 */
export function createSlidingWindowLimiter({
  windowMs,
  max,
  keyFn,
  message = 'Too many requests. Please slow down.',
}) {
  const buckets = new Map();

  // Periodic cleanup to keep memory bounded
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, active);
      }
    }
  }, Math.max(windowMs, 30000));

  if (typeof cleanup.unref === 'function') cleanup.unref();

  const middleware = (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const cutoff = now - windowMs;

    const history = (buckets.get(key) || []).filter((t) => t > cutoff);
    if (history.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((history[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    history.push(now);
    buckets.set(key, history);
    next();
  };

  middleware.reset = () => buckets.clear();
  return middleware;
}

// Strict competition requirement: max 5 chat messages per user every 10 seconds
export const chatRateLimiter = createSlidingWindowLimiter({
  windowMs: 10 * 1000,
  max: 5,
  keyFn: (req) => `chat:${req.user ? req.user._id.toString() : req.ip}`,
  message: 'Rate limit exceeded. Maximum 5 chat messages per 10 seconds.',
});

export const authRateLimiter = createSlidingWindowLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyFn: (req) => `auth:${req.ip}`,
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

export const askAiRateLimiter = createSlidingWindowLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyFn: (req) => `ask:${req.user ? req.user._id.toString() : req.ip}`,
  message: 'Too many AI questions right now. Please wait a moment.',
});
