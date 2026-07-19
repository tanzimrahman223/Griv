const express = require('express');
const gymController = require('../controllers/gymController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const gymValidators = require('../validators/gymValidators');

const router = express.Router();
router.get('/gym/setup', requireAuthentication, provideCsrfToken, gymController.show);
router.post(
  '/gym/setup',
  requireAuthentication,
  verifyCsrfToken,
  gymValidators,
  gymController.save,
);

module.exports = router;
