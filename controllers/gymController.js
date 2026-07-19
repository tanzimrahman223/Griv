const { validationResult } = require('express-validator');
const gymRepository = require('../models/gymRepository');
const gymService = require('../services/gymService');

function valuesFrom(body, gym = null) {
  return {
    name: body.name ?? gym?.name ?? '',
    address: body.address ?? gym?.address ?? '',
    latitude: body.latitude ?? gym?.latitude ?? '',
    longitude: body.longitude ?? gym?.longitude ?? '',
    radius: body.radius ?? gym?.verification_radius_meters ?? 150,
  };
}

function render(response, gym, values, errors = [], status = 200, requireConfirmation = false) {
  const mapsKey = process.env.GOOGLE_MAPS_BROWSER_KEY || '';
  const manualMode = !mapsKey && process.env.NODE_ENV !== 'production';
  return response.status(status).render('gym/setup', {
    title: gym ? 'Edit gym — Griv' : 'Set up your gym — Griv',
    description: 'Choose the gym Griv will use for workout verification.',
    gym,
    values,
    errors,
    requireConfirmation,
    mapsKey,
    manualMode,
    configurationMissing: !mapsKey && !manualMode,
  });
}

async function show(request, response, next) {
  try {
    const gym = await gymRepository.findByUserId(request.user.id);
    return render(response, gym, valuesFrom({}, gym));
  } catch (error) {
    return next(error);
  }
}

async function save(request, response, next) {
  const gym = await gymRepository.findByUserId(request.user.id);
  const errors = validationResult(request);
  if (!errors.isEmpty())
    return render(response, gym, valuesFrom(request.body, gym), errors.array(), 422);

  try {
    await gymService.saveGym(
      request.user.id,
      {
        name: request.body.name,
        address: request.body.address,
        latitude: request.body.latitude,
        longitude: request.body.longitude,
        radius: request.body.radius,
      },
      request.body.confirmReplace,
    );
    request.session.flash = { type: 'success', message: gym ? 'Gym updated.' : 'Gym selected.' };
    return response.redirect('/dashboard');
  } catch (error) {
    if (error.code === 'GYM_REPLACEMENT_CONFIRMATION_REQUIRED') {
      return render(
        response,
        gym,
        valuesFrom(request.body, gym),
        [{ msg: error.message }],
        409,
        true,
      );
    }
    return next(error);
  }
}

module.exports = { show, save };
