const activeWorkoutRepository = require('../models/activeWorkoutRepository');
const dashboardService = require('./dashboardService');
const accountabilityRepository = require('../models/accountabilityRepository');
const accountabilityService = require('./accountabilityService');

async function notifyCompletion(user, sessionId) {
  const session = await activeWorkoutRepository.findSession(sessionId, user.id);
  if (!session || session.status !== 'completed') {
    const error = new Error('Completed workout not found.');
    error.status = 404;
    throw error;
  }
  const date = String(session.scheduled_date).slice(0, 10);
  const partner = await accountabilityRepository.findByUserId(user.id);
  try {
    await accountabilityService.notifyWorkoutCompleted({ user, partner, session, date });
  } catch (error) {
    console.error('Workout-completed notification failed', {
      code: error.code || 'EMAIL_DELIVERY_ERROR',
    });
  }
  return session;
}

async function getCompletion(user, sessionId) {
  const session = await notifyCompletion(user, sessionId);
  const dashboard = await dashboardService.getDashboard(user);
  const date = String(session.scheduled_date).slice(0, 10);
  const verifiedSeconds = Number(session.verified_seconds);
  const hours = Math.floor(verifiedSeconds / 3600);
  const minutes = Math.floor((verifiedSeconds % 3600) / 60);
  const seconds = verifiedSeconds % 60;
  return {
    id: session.id,
    date,
    gymName: session.gym_name,
    duration: hours
      ? `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
      : `${minutes}m ${String(seconds).padStart(2, '0')}s`,
    streak: dashboard.metrics.currentStreak,
  };
}

module.exports = { getCompletion, notifyCompletion };
