jest.mock('../models/activeWorkoutRepository', () => ({ findSession: jest.fn() }));
jest.mock('../services/dashboardService', () => ({ getDashboard: jest.fn() }));
jest.mock('../models/accountabilityRepository', () => ({ findByUserId: jest.fn() }));
jest.mock('../services/accountabilityService', () => ({ notifyWorkoutCompleted: jest.fn() }));

const repository = require('../models/activeWorkoutRepository');
const dashboardService = require('../services/dashboardService');
const accountabilityRepository = require('../models/accountabilityRepository');
const completionService = require('../services/completionService');

describe('completion page service', () => {
  test('returns completed workout details and the updated streak', async () => {
    accountabilityRepository.findByUserId.mockResolvedValue(null);
    repository.findSession.mockResolvedValue({
      id: 22,
      status: 'completed',
      scheduled_date: '2026-07-18',
      verified_seconds: 2700,
      gym_name: 'Iron House',
    });
    dashboardService.getDashboard.mockResolvedValue({ metrics: { currentStreak: 6 } });

    const result = await completionService.getCompletion({ id: 7, first_name: 'Ada' }, 22);

    expect(repository.findSession).toHaveBeenCalledWith(22, 7);
    expect(result).toEqual({
      id: 22,
      date: '2026-07-18',
      gymName: 'Iron House',
      duration: '45m 00s',
      streak: 6,
    });
  });
});
