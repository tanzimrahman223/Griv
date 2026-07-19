const accountabilityRepository = require('../models/accountabilityRepository');

const LIMIT = 3;
const WINDOW_MINUTES = 15;

async function invitationRateLimit(request, response, next) {
  try {
    const count = await accountabilityRepository.countRecentInvitations(
      request.user.id,
      WINDOW_MINUTES,
    );
    if (count >= LIMIT) {
      response.set('Retry-After', String(WINDOW_MINUTES * 60));
      return response.status(429).send('Too many invitations. Wait 15 minutes and try again.');
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = invitationRateLimit;
