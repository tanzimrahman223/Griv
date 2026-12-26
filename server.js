require('dotenv').config();

const createApp = require('./app');
const pool = require('./config/database');
const { validateEnvironment } = require('./config/env');
const logger = require('./utils/logger');
const goalStore = require('./services/goalStore');
const goalNotifications = require('./services/goalNotifications');

validateEnvironment();

const app = createApp();
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
const server = app.listen(port, host, () => {
  logger.info('server_started', { port, environment: process.env.NODE_ENV || 'development' });
});

let sweepRunning = false;
async function sweepGoals() {
  if (sweepRunning) return;
  sweepRunning = true;
  try {
    await goalStore.sweep();
    await goalNotifications.flush();
  } catch (error) {
    logger.error('goal_worker_failed', { code: error.code || 'GOAL_WORKER_ERROR' });
  } finally {
    sweepRunning = false;
  }
}
const goalWorker = setInterval(sweepGoals, 60_000);
goalWorker.unref();
void sweepGoals();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(goalWorker);
  logger.info('shutdown_started', { signal });
  const forceTimer = setTimeout(() => {
    logger.error('shutdown_timeout', { signal });
    process.exit(1);
  }, 10000);
  forceTimer.unref();
  try {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    clearTimeout(forceTimer);
    logger.info('shutdown_complete', { signal });
    process.exit(0);
  } catch (error) {
    logger.error('shutdown_failed', { signal, code: error.code || 'SHUTDOWN_ERROR' });
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
