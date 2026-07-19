const pool = require('../config/database');
const logger = require('../utils/logger');

async function showHealth(request, response) {
  response.set('Cache-Control', 'no-store');
  try {
    await pool.query('SELECT 1');
    return response.status(200).json({ status: 'ok', service: 'griv', database: 'connected' });
  } catch (error) {
    logger.error('health_check_failed', {
      requestId: request.requestId,
      code: error.code || 'DATABASE_UNAVAILABLE',
    });
    return response
      .status(503)
      .json({ status: 'unavailable', service: 'griv', database: 'unavailable' });
  }
}

module.exports = { showHealth };
