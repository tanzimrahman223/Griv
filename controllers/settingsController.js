const { validationResult } = require('express-validator');
const settingsService = require('../services/settingsService');

const timezones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])];

function render(response, user, options = {}) {
  return response.status(options.status || 200).render('settings/index', {
    title: 'Settings | Griv',
    description: 'Manage your Griv profile, security, training setup, and notifications.',
    user,
    timezones,
    errors: options.errors || [],
    activeSection: options.activeSection || '',
    values: options.values || {},
  });
}

function show(request, response) {
  return render(response, request.user);
}

async function updateProfile(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(response, request.user, {
      status: 422,
      errors: errors.array(),
      activeSection: 'profile',
      values: request.body,
    });
  }
  try {
    await settingsService.updateProfile(request.user.id, request.body);
    request.session.flash = { type: 'success', message: 'Profile updated.' };
    return response.redirect('/settings');
  } catch (error) {
    return next(error);
  }
}

async function changePassword(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(response, request.user, {
      status: 422,
      errors: errors.array(),
      activeSection: 'password',
    });
  }
  try {
    await settingsService.changePassword(
      request.user.id,
      request.body.currentPassword,
      request.body.newPassword,
    );
    request.session.flash = { type: 'success', message: 'Password changed.' };
    return response.redirect('/settings');
  } catch (error) {
    if (['INVALID_CURRENT_PASSWORD', 'PASSWORD_UNCHANGED'].includes(error.code)) {
      return render(response, request.user, {
        status: error.status || 422,
        errors: [{ msg: error.message }],
        activeSection: 'password',
      });
    }
    return next(error);
  }
}

async function updatePreferences(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(response, request.user, {
      status: 422,
      errors: errors.array(),
      activeSection: 'notifications',
    });
  }
  try {
    await settingsService.updateNotificationPreferences(request.user.id, {
      completionEmails: request.body.completionEmails === 'on',
      missedEmails: request.body.missedEmails === 'on',
    });
    request.session.flash = { type: 'success', message: 'Email preferences updated.' };
    return response.redirect('/settings');
  } catch (error) {
    return next(error);
  }
}

async function updatePrivacy(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(response, request.user, {
      status: 422,
      errors: errors.array(),
      activeSection: 'privacy',
      values: request.body,
    });
  }
  try {
    await settingsService.updateLocationRetention(request.user.id, request.body.retentionDays);
    request.session.flash = { type: 'success', message: 'Location retention updated.' };
    return response.redirect('/settings');
  } catch (error) {
    return next(error);
  }
}

function destroySession(request) {
  return new Promise((resolve, reject) =>
    request.session.destroy((error) => (error ? reject(error) : resolve())),
  );
}

async function deleteAccount(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return render(response, request.user, {
      status: 422,
      errors: errors.array(),
      activeSection: 'deletion',
    });
  }
  try {
    await settingsService.deleteAccount(
      request.user.id,
      request.body.currentPassword,
      request.body.confirmationPhrase,
    );
    await destroySession(request);
    response.clearCookie('griv.sid');
    return response.redirect('/?accountDeleted=1');
  } catch (error) {
    if (['INVALID_CURRENT_PASSWORD', 'INVALID_CONFIRMATION'].includes(error.code)) {
      return render(response, request.user, {
        status: error.status || 422,
        errors: [{ msg: error.message }],
        activeSection: 'deletion',
      });
    }
    return next(error);
  }
}

module.exports = {
  show,
  updateProfile,
  changePassword,
  updatePreferences,
  updatePrivacy,
  deleteAccount,
};
