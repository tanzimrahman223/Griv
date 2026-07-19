const missedWorkoutService = require('../services/missedWorkoutService');
const locationPrivacyService = require('../services/locationPrivacyService');

async function markMissedWorkouts(_request, response, next) {
  try {
    const result = await missedWorkoutService.markAllUsers();
    return response.status(200).json({ status: 'ok', ...result });
  } catch (error) {
    return next(error);
  }
}

async function cleanupLocationSamples(_request, response, next) {
  try {
    const result = await locationPrivacyService.cleanupExpired();
    return response.status(200).json({ status: 'ok', ...result });
  } catch (error) {
    return next(error);
  }
}

module.exports = { markMissedWorkouts, cleanupLocationSamples };
