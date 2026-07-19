const express = require('express');
const cronController = require('../controllers/cronController');
const cronAuthentication = require('../middleware/cronAuthentication');

const router = express.Router();
router.post('/missed-workouts', cronAuthentication, cronController.markMissedWorkouts);
router.post('/location-retention', cronAuthentication, cronController.cleanupLocationSamples);
module.exports = router;
