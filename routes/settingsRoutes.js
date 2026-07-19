const express = require('express');
const controller = require('../controllers/settingsController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const {
  profileValidators,
  passwordValidators,
  preferenceValidators,
  privacyValidators,
  deletionValidators,
} = require('../validators/settingsValidators');
const createActionRateLimit = require('../middleware/actionRateLimit');

const router = express.Router();
const sensitiveSettingsRateLimit = createActionRateLimit({
  scope: 'sensitive-settings',
  limit: 5,
  windowSeconds: 900,
});
router.use('/settings', requireAuthentication);
router.get('/settings', provideCsrfToken, controller.show);
router.post('/settings/profile', verifyCsrfToken, profileValidators, controller.updateProfile);
router.post(
  '/settings/password',
  sensitiveSettingsRateLimit,
  verifyCsrfToken,
  passwordValidators,
  controller.changePassword,
);
router.post(
  '/settings/notifications',
  verifyCsrfToken,
  preferenceValidators,
  controller.updatePreferences,
);
router.post('/settings/privacy', verifyCsrfToken, privacyValidators, controller.updatePrivacy);
router.post(
  '/settings/delete',
  sensitiveSettingsRateLimit,
  verifyCsrfToken,
  deletionValidators,
  controller.deleteAccount,
);

module.exports = router;
