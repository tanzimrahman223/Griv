const crypto = require('crypto');
const repository = require('../models/securityRateLimitRepository');

function subject(request) {
  if (request.user?.id) return `user:${request.user.id}`;
  return `ip:${request.ip || request.socket.remoteAddress || 'unknown'}`;
}

function createActionRateLimit({ scope, limit, windowSeconds }) {
  return async function actionRateLimit(request, response, next) {
    try {
      const keyHash = crypto
        .createHmac(
          'sha256',
          process.env.SESSION_SECRET || 'development-only-session-secret-change-me',
        )
        .update(`${scope}:${subject(request)}`)
        .digest('hex');
      const entry = await repository.consume(keyHash, windowSeconds);
      const resetAt = new Date(entry.reset_at).getTime();
      response.set('RateLimit-Limit', String(limit));
      response.set('RateLimit-Remaining', String(Math.max(0, limit - entry.attempt_count)));
      response.set('RateLimit-Reset', String(Math.ceil(resetAt / 1000)));
      if (entry.attempt_count > limit) {
        response.set('Retry-After', String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
        const message = 'Too many requests. Wait before trying again.';
        return request.accepts('json')
          ? response.status(429).json({ error: message })
          : response.status(429).send(message);
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = createActionRateLimit;
