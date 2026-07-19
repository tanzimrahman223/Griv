jest.mock('../models/gymRepository', () => ({
  findByUserId: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
}));

const gymRepository = require('../models/gymRepository');
const gymService = require('../services/gymService');

const existing = {
  id: 3,
  user_id: 7,
  name: 'Old Gym',
  address: '1 Old St',
  latitude: '34',
  longitude: '-118',
  verification_radius_meters: 150,
};

describe('gym service', () => {
  test('requires explicit confirmation before replacing a location', async () => {
    gymRepository.findByUserId.mockResolvedValue(existing);
    await expect(
      gymService.saveGym(7, {
        name: 'New Gym',
        address: '2 New St',
        latitude: 35,
        longitude: -117,
        radius: 150,
      }),
    ).rejects.toMatchObject({ code: 'GYM_REPLACEMENT_CONFIRMATION_REQUIRED' });
    expect(gymRepository.update).not.toHaveBeenCalled();
  });

  test('updates only the gym belonging to the supplied user after confirmation', async () => {
    gymRepository.findByUserId.mockResolvedValue(existing);
    const replacement = {
      name: 'New Gym',
      address: '2 New St',
      latitude: 35,
      longitude: -117,
      radius: 200,
    };
    await gymService.saveGym(7, replacement, 'REPLACE');
    expect(gymRepository.update).toHaveBeenCalledWith(3, 7, replacement);
  });
});
