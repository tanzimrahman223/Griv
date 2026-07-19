const express = require('express');
const { param } = require('express-validator');
const controller = require('../controllers/locationPrivacyController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');

const router = express.Router();
const id = (name) => param(name).isInt({ min: 1 });
router.get('/location-data', requireAuthentication, provideCsrfToken, controller.index);
router.get(
  '/workouts/:sessionId/location-data',
  requireAuthentication,
  provideCsrfToken,
  id('sessionId'),
  controller.show,
);
router.post(
  '/workouts/:sessionId/location-data/:sampleId/delete',
  requireAuthentication,
  verifyCsrfToken,
  id('sessionId'),
  id('sampleId'),
  controller.remove,
);
module.exports = router;
