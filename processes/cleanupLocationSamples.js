require('dotenv').config();
const pool = require('../config/database');
const service = require('../services/locationPrivacyService');

service
  .cleanupExpired()
  .then((result) => console.warn('Location retention cleanup complete.', result))
  .catch((error) => {
    console.error('Location retention cleanup failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
