const express = require('express');
const historyController = require('../controllers/historyController');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken } = require('../middleware/csrf');

const router = express.Router();
router.get('/history', requireAuthentication, provideCsrfToken, historyController.showHistory);
module.exports = router;
