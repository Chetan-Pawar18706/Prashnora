// Small in-memory rate limiter. Good enough for a single-process deployment and
// dependency-free; swap for a shared store (Redis) when running multiple nodes.
export function createRateLimiter({ windowMs = 10 * 60 * 1000, max = 30 } = {}) {
  const buckets = new Map();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        message: 'Too many attempts. Please wait a few minutes and try again.'
      });
    }

    // Opportunistically drop expired buckets so the map cannot grow forever.
    if (buckets.size > 5000) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= now) {
          buckets.delete(bucketKey);
        }
      }
    }

    return next();
  };
}
