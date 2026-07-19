jest.mock('../models/historyRepository');
const repository = require('../models/historyRepository');
const historyService = require('../services/historyService');

describe('historyService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    repository.count.mockResolvedValue(12);
    repository.findSchedules.mockResolvedValue([
      { weekday: 1, is_active: true, required_minutes: 30, created_at: '2026-07-01T00:00:00Z' },
    ]);
    repository.findAllSessions.mockResolvedValue([]);
    repository.findPage.mockResolvedValue([
      {
        id: 1,
        scheduled_date: '2026-07-13',
        required_minutes: 30,
        verified_seconds: 1850,
        status: 'completed',
        started_at: '2026-07-13T15:00:00Z',
        completed_at: '2026-07-13T15:31:00Z',
        gym_name: 'Discipline Club',
      },
    ]);
  });

  test('applies an allowed status and parameterized pagination inputs', async () => {
    const result = await historyService.getHistory(
      { id: 4, timezone: 'America/Los_Angeles' },
      { status: 'completed', page: '2' },
      new Date('2026-07-18T12:00:00Z'),
    );
    expect(repository.findPage).toHaveBeenCalledWith(4, ['completed'], 10, 10);
    expect(result.pagination).toMatchObject({ page: 2, totalPages: 2, hasPrevious: true });
    expect(result.sessions[0]).toMatchObject({
      scheduleLabel: 'Scheduled',
      verifiedMinutes: 30,
      statusLabel: 'Completed',
    });
  });

  test('ignores unsupported filters and unsafe page values', async () => {
    await historyService.getHistory({ id: 4, timezone: 'UTC' }, { status: 'active', page: '-9' });
    expect(repository.findPage).toHaveBeenCalledWith(4, historyService.ALLOWED_STATUSES, 10, 0);
  });
});
