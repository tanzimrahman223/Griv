jest.mock('../models/scheduleRepository', () => ({
  findByUserId: jest.fn(),
  replaceForUser: jest.fn(),
}));
const scheduleRepository = require('../models/scheduleRepository');
const scheduleService = require('../services/scheduleService');

describe('schedule service', () => {
  test('fills missing weekdays and preserves saved values', async () => {
    scheduleRepository.findByUserId.mockResolvedValue([
      { weekday: 1, required_minutes: 60, is_active: true },
    ]);
    const result = await scheduleService.getSchedule(7);
    expect(result).toHaveLength(7);
    expect(result[0]).toMatchObject({ name: 'Monday', isActive: true, requiredMinutes: 60 });
    expect(result[6]).toMatchObject({ name: 'Sunday', isActive: false });
  });

  test('rejects an empty schedule before persistence', async () => {
    const empty = scheduleService.days.map((day) => ({
      ...day,
      isActive: false,
      requiredMinutes: 45,
    }));
    await expect(scheduleService.saveSchedule(7, empty)).rejects.toMatchObject({
      code: 'SCHEDULE_DAY_REQUIRED',
    });
    expect(scheduleRepository.replaceForUser).not.toHaveBeenCalled();
  });
});
