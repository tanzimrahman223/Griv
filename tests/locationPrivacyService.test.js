jest.mock('../models/locationPrivacyRepository');
const repository = require('../models/locationPrivacyRepository');
const service = require('../services/locationPrivacyService');

describe('location privacy service', () => {
  beforeEach(() => jest.clearAllMocks());
  test('scopes detail lookup to the signed-in user', async () => {
    repository.findSession.mockResolvedValue(null);
    await expect(service.detail({ id: 7, timezone: 'UTC' }, 12)).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.findSession).toHaveBeenCalledWith(7, 12);
  });
  test('does not delete evidence from an active workout', async () => {
    repository.findSession.mockResolvedValue({ status: 'active' });
    await expect(service.remove(7, 12, 3)).rejects.toMatchObject({ code: 'ACTIVE_SESSION' });
    expect(repository.deleteSample).not.toHaveBeenCalled();
  });
  test('deletes a sample from a finished owned workout', async () => {
    repository.findSession.mockResolvedValue({ status: 'completed' });
    repository.deleteSample.mockResolvedValue(true);
    await expect(service.remove(7, 12, 3)).resolves.toBe(true);
    expect(repository.deleteSample).toHaveBeenCalledWith(7, 12, 3);
  });
});
