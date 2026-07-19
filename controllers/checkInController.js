const { validationResult } = require('express-validator');
const checkInService = require('../services/checkInService');

function render(response, context, errors = [], status = 200) {
  return response.status(status).render('workouts/start', {
    title: 'Gym check-in — Griv',
    description: 'Verify your gym location and begin your workout.',
    context,
    errors,
  });
}

async function show(request, response, next) {
  try {
    return render(response, await checkInService.getStartContext(request.user));
  } catch (error) {
    return next(error);
  }
}

async function create(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(
      response,
      await checkInService.getStartContext(request.user),
      errors.array(),
      422,
    );
  }

  try {
    const result = await checkInService.checkIn(request.user, {
      latitude: request.body.latitude,
      longitude: request.body.longitude,
      accuracy: request.body.accuracy,
    });
    request.session.flash = {
      type: 'success',
      message: `Check-in verified. Workout #${result.session.id} is now active.`,
    };
    return response.redirect(`/workouts/${result.session.id}`);
  } catch (error) {
    const expected = [
      'POOR_ACCURACY',
      'OUTSIDE_GEOFENCE',
      'MISSING_GYM',
      'MISSING_SCHEDULE',
      'UNSCHEDULED_DAY',
      'ALREADY_COMPLETED',
      'ACTIVE_SESSION_EXISTS',
    ];
    if (expected.includes(error.code)) {
      const status = ['ALREADY_COMPLETED', 'ACTIVE_SESSION_EXISTS'].includes(error.code)
        ? 409
        : 422;
      return render(
        response,
        await checkInService.getStartContext(request.user),
        [{ msg: error.message }],
        status,
      );
    }
    return next(error);
  }
}

module.exports = { show, create };
