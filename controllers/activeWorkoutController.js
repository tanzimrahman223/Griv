const { validationResult } = require('express-validator');
const service = require('../services/activeWorkoutService');
const completionService = require('../services/completionService');

async function show(request, response, next) {
  try {
    const workout = await service.getSession(request.user.id, request.params.sessionId);
    response.render('workouts/active', {
      title: 'Active workout — Griv',
      description: 'Your server-verified Griv workout timer.',
      workout,
    });
  } catch (error) {
    next(error);
  }
}

async function sample(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) return response.status(422).json({ error: errors.array()[0].msg });

  try {
    const state = await service.submitSample(request.user.id, request.params.sessionId, {
      latitude: request.body.latitude,
      longitude: request.body.longitude,
      accuracy: request.body.accuracy,
    });
    if (state.status === 'completed') {
      await completionService.notifyCompletion(request.user, request.params.sessionId);
    }
    return response.json({ state });
  } catch (error) {
    if (error.code === 'SESSION_NOT_ACTIVE')
      return response.status(409).json({ error: error.message });
    if (error.code === 'SESSION_NOT_FOUND')
      return response.status(404).json({ error: error.message });
    return next(error);
  }
}

async function abandon(request, response, next) {
  try {
    await service.abandon(request.user.id, request.params.sessionId);
    request.session.flash = {
      type: 'success',
      message: 'Workout abandoned. No additional time will count.',
    };
    return response.redirect('/dashboard');
  } catch (error) {
    return next(error);
  }
}

async function complete(request, response, next) {
  try {
    await service.complete(request.user.id, request.params.sessionId);
    return response.redirect(`/workouts/${request.params.sessionId}/completed`);
  } catch (error) {
    if (
      ['COMPLETION_NOT_ELIGIBLE', 'ALREADY_COMPLETED', 'IMMUTABLE_SESSION'].includes(error.code)
    ) {
      return response.status(409).json({ error: error.message });
    }
    return next(error);
  }
}

module.exports = { show, sample, abandon, complete };
