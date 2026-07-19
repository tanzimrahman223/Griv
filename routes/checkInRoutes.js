const express = require('express');
const checkInController = require('../controllers/checkInController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const checkInValidators = require('../validators/checkInValidators');
const createActionRateLimit = require('../middleware/actionRateLimit');

const router = express.Router();
const checkInRateLimit = createActionRateLimit({
  scope: 'workout-check-in',
  limit: 10,
  windowSeconds: 900,
});
router.get('/workouts/start', requireAuthentication, provideCsrfToken, checkInController.show);
router.post(
  '/workouts/start',
  requireAuthentication,
  checkInRateLimit,
  verifyCsrfToken,
  checkInValidators,
  checkInController.create,
);

module.exports = router;
