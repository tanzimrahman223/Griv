const gymRepository = require('../models/gymRepository');

function locationChanged(existing, gym) {
  return (
    existing.name !== gym.name ||
    existing.address !== gym.address ||
    Number(existing.latitude) !== gym.latitude ||
    Number(existing.longitude) !== gym.longitude
  );
}

async function saveGym(userId, gym, confirmReplace) {
  const existing = await gymRepository.findByUserId(userId);
  if (!existing) return gymRepository.create(userId, gym);

  if (locationChanged(existing, gym) && confirmReplace !== 'REPLACE') {
    const error = new Error('Confirm that you want to replace your selected gym.');
    error.code = 'GYM_REPLACEMENT_CONFIRMATION_REQUIRED';
    throw error;
  }

  return gymRepository.update(existing.id, userId, gym);
}

module.exports = { saveGym };
