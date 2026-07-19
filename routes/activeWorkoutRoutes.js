const express = require('express');
const { param, validationResult } = require('express-validator');
const controller = require('../controllers/activeWorkoutController');
const completionController = require('../controllers/completionController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const locationSampleValidators = require('../validators/locationSampleValidators');
const createActionRateLimit = require('../middleware/actionRateLimit');

const router = express.Router();
const sampleRateLimit = createActionRateLimit({
  scope: 'location-sample',
  limit: 6,
  windowSeconds: 60,
});
const sessionIdValidator = param('sessionId')
  .isInt({ min: 1 })
  .withMessage('Invalid workout session.');
function requireValidSessionId(request, _response, next) {
  if (validationResult(request).isEmpty()) return next();
  const error = new Error('Workout session not found.');
  error.status = 404;
  return next(error);
}

router.get(
  '/workouts/:sessionId',
  requireAuthentication,
  sessionIdValidator,
  requireValidSessionId,
  provideCsrfToken,
  controller.show,
);
router.get(
  '/workouts/:sessionId/completed',
  requireAuthentication,
  sessionIdValidator,
  requireValidSessionId,
  provideCsrfToken,
  completionController.show,
);
router.post(
  '/workouts/:sessionId/samples',
  requireAuthentication,
  sessionIdValidator,
  requireValidSessionId,
  sampleRateLimit,
  verifyCsrfToken,
  locationSampleValidators,
  controller.sample,
);
router.post(
  '/workouts/:sessionId/abandon',
  requireAuthentication,
  sessionIdValidator,
  requireValidSessionId,
  verifyCsrfToken,
  controller.abandon,
);
router.post(
  '/workouts/:sessionId/complete',
  requireAuthentication,
  sessionIdValidator,
  requireValidSessionId,
  verifyCsrfToken,
  controller.complete,
);

module.exports = router;
