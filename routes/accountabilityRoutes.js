const express = require('express');
const controller = require('../controllers/accountabilityController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const invitationRateLimit = require('../middleware/invitationRateLimit');
const { partnerValidators } = require('../validators/accountabilityValidators');

const router = express.Router();
router.get('/accountability', requireAuthentication, provideCsrfToken, controller.show);
router.post(
  '/accountability',
  requireAuthentication,
  invitationRateLimit,
  verifyCsrfToken,
  partnerValidators,
  controller.save,
);
router.post(
  '/accountability/resend',
  requireAuthentication,
  invitationRateLimit,
  verifyCsrfToken,
  controller.resend,
);
router.post('/accountability/remove', requireAuthentication, verifyCsrfToken, controller.remove);
router.get('/accountability/invitations/:token', provideCsrfToken, controller.showInvitation);
router.post('/accountability/invitations/:token/accept', verifyCsrfToken, controller.respond);
router.post('/accountability/invitations/:token/decline', verifyCsrfToken, controller.respond);

module.exports = router;
