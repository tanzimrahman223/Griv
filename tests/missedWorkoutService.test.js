jest.mock('../models/missedWorkoutRepository');
jest.mock('../models/accountabilityRepository');
jest.mock('../services/accountabilityService');
const repository = require('../models/missedWorkoutRepository');
const accountabilityRepository = require('../models/accountabilityRepository');
const accountabilityService = require('../services/accountabilityService');
const service = require('../services/missedWorkoutService');

describe('missedWorkoutService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    accountabilityRepository.findByUserId.mockResolvedValue(null);
  });

  test('creates obligations for different required weekdays only', () => {
    const rows = service.buildObligations(
      [
        { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-07-13T00:00:00Z' },
        { weekday: 4, required_minutes: 45, is_active: true, created_at: '2026-07-13T00:00:00Z' },
      ],
      'UTC',
      '2026-07-19',
    );
    expect(rows).toEqual([
      { date: '2026-07-13', requiredMinutes: 30 },
      { date: '2026-07-16', requiredMinutes: 45 },
    ]);
  });

  test('does not mark the local current day missed near a timezone boundary', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-06-01T00:00:00Z' },
    ]);
    repository.markForUser.mockResolvedValue(1);
    await service.markForUser(
      { id: 7, timezone: 'America/Los_Angeles' },
      new Date('2026-07-07T01:00:00Z'),
    );
    const obligations = repository.markForUser.mock.calls[0][3];
    expect(obligations.at(-1).date).toBe('2026-06-29');
  });

  test('is safely repeatable through repository conflict handling', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-07-13T00:00:00Z' },
    ]);
    repository.markForUser.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const user = { id: 1, timezone: 'UTC' };
    expect(await service.markForUser(user, new Date('2026-07-14T12:00:00Z'))).toBe(1);
    expect(await service.markForUser(user, new Date('2026-07-14T12:00:00Z'))).toBe(0);
  });

  test('does not email an unaccepted partner', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-07-13T00:00:00Z' },
    ]);
    repository.markForUser.mockResolvedValue(1);
    accountabilityRepository.findByUserId.mockResolvedValue({ invitation_status: 'pending' });
    await service.markForUser({ id: 1, timezone: 'UTC' }, new Date('2026-07-14T12:00:00Z'));
    expect(repository.findDeliverableMissed).not.toHaveBeenCalled();
    expect(accountabilityService.notifyWorkoutMissed).not.toHaveBeenCalled();
  });

  test('delivers each eligible miss to an accepted partner', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-07-13T00:00:00Z' },
    ]);
    repository.markForUser.mockResolvedValue(1);
    const partner = { invitation_status: 'accepted', email: 'partner@example.com' };
    const session = { id: 44, scheduled_date: '2026-07-13', verified_seconds: 0 };
    accountabilityRepository.findByUserId.mockResolvedValue(partner);
    repository.findDeliverableMissed.mockResolvedValue([session]);
    accountabilityService.notifyWorkoutMissed.mockResolvedValue({ logId: 9 });
    const user = { id: 1, first_name: 'Ada', timezone: 'UTC' };
    await service.markForUser(user, new Date('2026-07-14T12:00:00Z'));
    expect(accountabilityService.notifyWorkoutMissed).toHaveBeenCalledWith({
      user,
      partner,
      session,
      date: '2026-07-13',
    });
  });

  test('keeps the missed outcome when delivery fails', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, required_minutes: 30, is_active: true, created_at: '2026-07-13T00:00:00Z' },
    ]);
    repository.markForUser.mockResolvedValue(1);
    accountabilityRepository.findByUserId.mockResolvedValue({ invitation_status: 'accepted' });
    repository.findDeliverableMissed.mockResolvedValue([{ id: 44, scheduled_date: '2026-07-13' }]);
    accountabilityService.notifyWorkoutMissed.mockRejectedValue(new Error('temporary outage'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      service.markForUser({ id: 1, timezone: 'UTC' }, new Date('2026-07-14T12:00:00Z')),
    ).resolves.toBe(1);
    expect(console.error).toHaveBeenCalled();
    console.error.mockRestore();
  });
});
