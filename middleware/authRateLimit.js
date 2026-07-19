const crypto = require('crypto');
const repository = require('../models/securityRateLimitRepository');
const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 10;

function clientKey(request) {
  const ip = request.ip || request.socket.remoteAddress || 'unknown';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function keyHash(request) {
  return crypto
    .createHmac('sha256', process.env.SESSION_SECRET || 'development-only-session-secret-change-me')
    .update(`auth:${clientKey(request)}`)
    .digest('hex');
}

async function authRateLimit(request, response, next) {
  try {
    const key = keyHash(request);
    const entry = await repository.consume(key, WINDOW_MS / 1000);
    const resetAt = new Date(entry.reset_at).getTime();
    response.set('RateLimit-Limit', String(LIMIT));
    response.set('RateLimit-Remaining', String(Math.max(0, LIMIT - entry.attempt_count)));
    response.set('RateLimit-Reset', String(Math.ceil(resetAt / 1000)));
    if (entry.attempt_count > LIMIT) {
      response.set('Retry-After', String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
      return response.status(429).send('Too many attempts. Wait 15 minutes and try again.');
    }
    response.on('finish', () => {
      if (response.statusCode < 400) Promise.resolve(repository.clear(key)).catch(() => {});
    });
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = authRateLimit;
module.exports.keyHash = keyHash;
