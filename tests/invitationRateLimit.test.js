jest.mock('../models/accountabilityRepository');
const repository = require('../models/accountabilityRepository');
const rateLimit = require('../middleware/invitationRateLimit');

describe('invitationRateLimit', () => {
  test('allows invitations below the persisted limit', async () => {
    repository.countRecentInvitations.mockResolvedValue(2);
    const next = jest.fn();
    await rateLimit({ user: { id: 7 } }, { set: jest.fn() }, next);
    expect(next).toHaveBeenCalledWith();
  });

  test('blocks a fourth invitation within fifteen minutes', async () => {
    repository.countRecentInvitations.mockResolvedValue(3);
    const send = jest.fn();
    const response = { set: jest.fn(), status: jest.fn(() => ({ send })) };
    await rateLimit({ user: { id: 7 } }, response, jest.fn());
    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.set).toHaveBeenCalledWith('Retry-After', '900');
  });
});
