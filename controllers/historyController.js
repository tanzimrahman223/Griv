const historyService = require('../services/historyService');
const missedWorkoutService = require('../services/missedWorkoutService');

async function showHistory(request, response, next) {
  try {
    await missedWorkoutService.markForUser(request.user);
    const history = await historyService.getHistory(request.user, request.query);
    response.render('pages/history', {
      title: 'Workout history — Griv',
      description: 'Review your verified workouts, streaks, and training consistency.',
      history,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { showHistory };
