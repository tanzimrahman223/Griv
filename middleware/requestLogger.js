const logger = require('../utils/logger');

function requestLogger(request, response, next) {
  if (process.env.NODE_ENV !== 'production') return next();
  const started = process.hrtime.bigint();
  response.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    logger.info('http_request', {
      requestId: request.requestId,
      method: request.method,
      path: request.path.replace(/^(\/goals\/invite\/\d+\/)[^/]+$/, '$1[redacted]'),
      status: response.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      cfRay: request.get('CF-Ray') || undefined,
    });
  });
  return next();
}

module.exports = requestLogger;
