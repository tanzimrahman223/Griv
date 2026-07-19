const completionService = require('../services/completionService');

async function show(request, response, next) {
  try {
    const completion = await completionService.getCompletion(
      request.user,
      request.params.sessionId,
    );
    response.render('workouts/completed', {
      title: 'Workout complete — Griv',
      description: 'Your Griv workout was verified and completed.',
      completion,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { show };
