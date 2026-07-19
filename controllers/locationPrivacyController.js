const service = require('../services/locationPrivacyService');

async function index(request, response, next) {
  try {
    response.render('pages/locationData', {
      title: 'Location data | Griv',
      description: 'Review the location samples stored for your verified workouts.',
      sessions: await service.list(request.user.id),
    });
  } catch (error) {
    next(error);
  }
}

async function show(request, response, next) {
  try {
    response.render('pages/locationDataDetail', {
      title: 'Workout location data | Griv',
      description: 'Review precise location samples for one workout.',
      workout: await service.detail(request.user, request.params.sessionId),
    });
  } catch (error) {
    next(error);
  }
}

async function remove(request, response, next) {
  try {
    const removed = await service.remove(
      request.user.id,
      request.params.sessionId,
      request.params.sampleId,
    );
    if (!removed) {
      const error = new Error('Location sample not found.');
      error.status = 404;
      throw error;
    }
    request.session.flash = { type: 'success', message: 'Location sample deleted.' };
    response.redirect(`/workouts/${request.params.sessionId}/location-data`);
  } catch (error) {
    next(error);
  }
}

module.exports = { index, show, remove };
