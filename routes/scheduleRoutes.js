const express = require('express');
const scheduleController = require('../controllers/scheduleController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const scheduleValidators = require('../validators/scheduleValidators');

const router = express.Router();
router.get(
  '/schedule/setup',
  requireAuthentication,
  provideCsrfToken,
  scheduleController.showSetup,
);
router.get('/schedule/edit', requireAuthentication, provideCsrfToken, scheduleController.showEdit);
router.post(
  '/schedule',
  requireAuthentication,
  verifyCsrfToken,
  scheduleValidators,
  scheduleController.save,
);

module.exports = router;
