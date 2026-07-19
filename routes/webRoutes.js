const express = require('express');
const homeController = require('../controllers/homeController');
const dashboardController = require('../controllers/dashboardController');
const legalController = require('../controllers/legalController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken } = require('../middleware/csrf');

const router = express.Router();

router.get('/', provideCsrfToken, homeController.showHome);
router.get('/privacy', legalController.privacy);
router.get('/terms', legalController.terms);
router.get(
  '/dashboard',
  requireAuthentication,
  provideCsrfToken,
  dashboardController.showDashboard,
);

module.exports = router;
