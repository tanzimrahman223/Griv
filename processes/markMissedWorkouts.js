require('dotenv').config();
const pool = require('../config/database');
const missedWorkoutService = require('../services/missedWorkoutService');

missedWorkoutService
  .markAllUsers()
  .then(({ users, inserted }) =>
    console.warn(`Checked ${users} users; marked ${inserted} workouts missed.`),
  )
  .catch((error) => {
    console.error('Unable to mark missed workouts', {
      code: error.code || 'MISSED_WORKOUT_PROCESS_ERROR',
    });
    process.exitCode = 1;
  })
  .finally(() => pool.end());
