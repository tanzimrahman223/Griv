require('dotenv').config();
const pool = require('../config/database');
const { DEMO_EMAIL, assertDemoEnvironment } = require('./demoSeed');

async function resetDemo() {
  assertDemoEnvironment();
  const result = await pool.query('DELETE FROM users WHERE email = $1', [DEMO_EMAIL]);
  return result.rowCount;
}

if (require.main === module) {
  resetDemo()
    .then((removed) => console.warn('Griv demo data reset.', { removedUsers: removed }))
    .catch((error) => {
      console.error('Demo reset failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { resetDemo };
