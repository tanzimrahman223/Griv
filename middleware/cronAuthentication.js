const crypto = require('crypto');

function cronAuthentication(request, response, next) {
  const configured = process.env.CRON_SECRET || '';
  if (configured.length < 32) {
    return response.status(503).json({ error: 'Cron authentication is not configured.' });
  }
  const authorization = request.get('authorization') || '';
  const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const expectedDigest = crypto.createHash('sha256').update(configured).digest();
  const suppliedDigest = crypto.createHash('sha256').update(supplied).digest();
  if (!supplied || !crypto.timingSafeEqual(expectedDigest, suppliedDigest)) {
    return response.status(401).json({ error: 'Unauthorized.' });
  }
  return next();
}

module.exports = cronAuthentication;
