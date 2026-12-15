/** Token bucket: `capacity` events at once, refilled at `perSecond`. */
export function createRateLimiter(capacity: number, perSecond: number) {
  let tokens = capacity;
  let last = Date.now();
  return function allow(): boolean {
    const now = Date.now();
    tokens = Math.min(capacity, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
