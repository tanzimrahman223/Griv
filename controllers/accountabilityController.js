const { validationResult } = require('express-validator');
const accountabilityRepository = require('../models/accountabilityRepository');
const accountabilityService = require('../services/accountabilityService');

function renderSetup(response, partner, values = {}, errors = [], status = 200) {
  return response.status(status).render('accountability/setup', {
    title: 'Accountability partner | Griv',
    description: 'Manage the person who keeps your Griv training accountable.',
    partner,
    values: {
      name: values.name ?? partner?.name ?? '',
      email: values.email ?? partner?.email ?? '',
    },
    errors,
  });
}

async function show(request, response, next) {
  try {
    const partner = await accountabilityRepository.findByUserId(request.user.id);
    return renderSetup(response, partner);
  } catch (error) {
    return next(error);
  }
}

async function save(request, response, next) {
  const errors = validationResult(request);
  const partner = await accountabilityRepository.findByUserId(request.user.id);
  if (!errors.isEmpty()) return renderSetup(response, partner, request.body, errors.array(), 422);
  try {
    await accountabilityService.savePartner(request.user, request.body);
    request.session.flash = { type: 'success', message: 'Invitation sent.' };
    return response.redirect('/accountability');
  } catch (error) {
    if (error.code === 'SELF_INVITATION') {
      return renderSetup(response, partner, request.body, [{ msg: error.message }], 422);
    }
    return next(error);
  }
}

async function resend(request, response, next) {
  try {
    await accountabilityService.resendInvitation(request.user);
    request.session.flash = { type: 'success', message: 'Invitation sent again.' };
    return response.redirect('/accountability');
  } catch (error) {
    return next(error);
  }
}

async function remove(request, response, next) {
  try {
    await accountabilityService.removePartner(request.user);
    request.session.flash = { type: 'success', message: 'Accountability partner removed.' };
    return response.redirect('/accountability');
  } catch (error) {
    return next(error);
  }
}

async function showInvitation(request, response, next) {
  try {
    const invitation = await accountabilityService.getInvitation(request.params.token);
    return response.render('accountability/invitation', {
      title: 'Accountability invitation | Griv',
      description: 'Respond to a Griv accountability invitation.',
      invitation: {
        name: invitation.name,
        ownerFirstName: invitation.owner_first_name,
        status: invitation.invitation_status,
      },
      token: request.params.token,
    });
  } catch (error) {
    return next(error);
  }
}

async function respond(request, response, next) {
  try {
    const invitation = await accountabilityService.respondToInvitation(
      request.params.token,
      request.params.decision === 'accept' ? 'accepted' : 'declined',
    );
    return response.render('accountability/responded', {
      title: 'Invitation response | Griv',
      description: 'Your Griv accountability invitation response.',
      decision: invitation.invitation_status,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { show, save, resend, remove, showInvitation, respond };
