const express = require('express');
const authController = require('../controllers/authController');
const authRateLimit = require('../middleware/authRateLimit');
const { requireGuest } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const { registrationValidators, loginValidators } = require('../validators/authValidators');

const router = express.Router();
router.get('/register', requireGuest, provideCsrfToken, authController.showRegister);
router.post(
  '/register',
  requireGuest,
  authRateLimit,
  verifyCsrfToken,
  registrationValidators,
  authController.register,
);
router.get('/login', requireGuest, provideCsrfToken, authController.showLogin);
router.post(
  '/login',
  requireGuest,
  authRateLimit,
  verifyCsrfToken,
  loginValidators,
  authController.login,
);
router.post('/logout', verifyCsrfToken, authController.logout);

module.exports = router;
