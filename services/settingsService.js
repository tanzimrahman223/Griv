const bcrypt = require('bcrypt');
const userRepository = require('../models/userRepository');

const BCRYPT_ROUNDS = 12;

function settingsError(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

async function verifyCurrentPassword(userId, password) {
  const user = await userRepository.findUserWithPasswordById(userId);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw settingsError('INVALID_CURRENT_PASSWORD', 'Current password is incorrect.', 401);
  }
  return user;
}

async function updateProfile(userId, input) {
  return userRepository.updateProfile(userId, input);
}

async function changePassword(userId, currentPassword, newPassword) {
  const user = await verifyCurrentPassword(userId, currentPassword);
  if (await bcrypt.compare(newPassword, user.password_hash)) {
    throw settingsError(
      'PASSWORD_UNCHANGED',
      'Choose a password different from your current password.',
    );
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  return userRepository.updatePassword(userId, passwordHash);
}

async function updateNotificationPreferences(userId, preferences) {
  return userRepository.updateNotificationPreferences(
    userId,
    preferences.completionEmails,
    preferences.missedEmails,
  );
}

async function updateLocationRetention(userId, retentionDays) {
  return userRepository.updateLocationRetention(userId, Number(retentionDays));
}

async function deleteAccount(userId, currentPassword, confirmationPhrase) {
  if (confirmationPhrase !== 'DELETE MY ACCOUNT') {
    throw settingsError('INVALID_CONFIRMATION', 'Type DELETE MY ACCOUNT exactly to confirm.');
  }
  await verifyCurrentPassword(userId, currentPassword);
  return userRepository.deleteAccount(userId);
}

module.exports = {
  updateProfile,
  changePassword,
  updateNotificationPreferences,
  updateLocationRetention,
  deleteAccount,
  verifyCurrentPassword,
};
