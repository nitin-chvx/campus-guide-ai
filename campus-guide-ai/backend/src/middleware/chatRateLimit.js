const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MESSAGE = 'Too many questions. Please wait and try again.';

export function createChatRateLimiter({ now = Date.now } = {}) {
  const requestsByIp = new Map();
  let lastCleanupAt = Number.NEGATIVE_INFINITY;

  function limitChatRequests(req, res, next) {
    const timestamp = now();
    if (timestamp - lastCleanupAt >= 60 * MINUTE_MS) {
      for (const [storedIp, storedRequests] of requestsByIp) {
        if (storedRequests.length === 0 || timestamp - storedRequests[storedRequests.length - 1] >= DAY_MS) {
          requestsByIp.delete(storedIp);
        }
      }
      lastCleanupAt = timestamp;
    }

    const ip = req.ip || 'unknown';
    const requests = (requestsByIp.get(ip) || []).filter((time) => timestamp - time < DAY_MS);
    const minuteRequests = requests.filter((time) => timestamp - time < MINUTE_MS);

    if (minuteRequests.length >= 15 || requests.length >= 200) {
      const minuteRetryAt = minuteRequests.length >= 15
        ? minuteRequests[minuteRequests.length - 15] + MINUTE_MS
        : Number.NEGATIVE_INFINITY;
      const dayRetryAt = requests.length >= 200
        ? requests[requests.length - 200] + DAY_MS
        : Number.NEGATIVE_INFINITY;
      const retryAt = Math.max(minuteRetryAt, dayRetryAt);
      res.set('Retry-After', String(Math.max(1, Math.ceil((retryAt - timestamp) / 1000))));
      return res.status(429).json({ success: false, message: MESSAGE });
    }

    requests.push(timestamp);
    requestsByIp.set(ip, requests);
    return next();
  }

  limitChatRequests.getStoredIpCount = () => requestsByIp.size;
  return limitChatRequests;
}

export default createChatRateLimiter();
