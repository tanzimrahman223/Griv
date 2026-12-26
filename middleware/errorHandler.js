const logger = require('../utils/logger');

function errorHandler(error, request, response, _next) {
  const proposedStatus = Number(error.status || error.statusCode);
  const status = proposedStatus >= 400 && proposedStatus <= 599 ? proposedStatus : 500;

  if (status >= 500) {
    logger.error('request_failed', {
      requestId: request.requestId,
      method: request.method,
      path: request.path.replace(/^(\/goals\/invite\/\d+\/)[^/]+$/, '$1[redacted]'),
      errorCode: error.code || 'INTERNAL_ERROR',
      errorName: error.name || 'Error',
    });
  }

  if (request.accepts('html')) {
    return response.status(status).render('errors/500', {
      title: 'Something went wrong — Griv',
      description: 'An unexpected error occurred.',
      status,
      requestId: request.requestId,
    });
  }

  return response.status(status).json({
    error: status >= 500 ? 'Internal server error' : error.message,
    requestId: request.requestId,
  });
}

module.exports = errorHandler;
