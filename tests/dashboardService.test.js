jest.mock('../models/dashboardRepository', () => ({
  findGym: jest.fn(),
  findSchedules: jest.fn(),
  findSessionsBetween: jest.fn(),
  findRecentSessions: jest.fn(),
  findOutcomeSessions: jest.fn(),
}));

const dashboardRepository = require('../models/dashboardRepository');
const dashboardService = require('../services/dashboardService');

const user = { id: 7, first_name: 'Ada', timezone: 'America/Los_Angeles' };
const schedules = [
  { weekday: 1, required_minutes: 45, is_active: true, created_at: '2026-07-01T00:00:00Z' },
  { weekday: 3, required_minutes: 60, is_active: true, created_at: '2026-07-01T00:00:00Z' },
  { weekday: 5, required_minutes: 45, is_active: true, created_at: '2026-07-01T00:00:00Z' },
];
const completedSessions = [
  {
    id: 2,
    scheduled_date: '2026-07-15',
    required_minutes: 60,
    verified_seconds: 3600,
    status: 'completed',
  },
  {
    id: 1,
    scheduled_date: '2026-07-13',
    required_minutes: 45,
    verified_seconds: 2700,
    status: 'completed',
  },
];

describe('dashboard service', () => {
  beforeEach(() => jest.clearAllMocks());

  test('builds timezone-aware workout, streak, and weekly metrics', async () => {
    dashboardRepository.findGym.mockResolvedValue({
      id: 4,
      name: 'Iron House',
      address: '10 Main St',
      verification_radius_meters: 150,
    });
    dashboardRepository.findSchedules.mockResolvedValue(schedules);
    dashboardRepository.findSessionsBetween.mockResolvedValue(completedSessions);
    dashboardRepository.findRecentSessions.mockResolvedValue([
      { ...completedSessions[0], gym_name: 'Iron House' },
    ]);
    dashboardRepository.findOutcomeSessions.mockResolvedValue(completedSessions);

    const result = await dashboardService.getDashboard(user, new Date('2026-07-15T20:00:00.000Z'));

    expect(result.today).toMatchObject({
      date: '2026-07-15',
      isScheduled: true,
      requiredMinutes: 60,
      status: 'completed',
    });
    expect(result.metrics).toEqual({
      currentStreak: 2,
      completedThisWeek: 2,
      weeklyPercentage: 67,
      scheduledThisWeek: 3,
    });
    expect(result.schedule).toHaveLength(7);
    expect(result.recentSessions[0]).toMatchObject({
      gymName: 'Iron House',
      verifiedMinutes: 60,
      statusLabel: 'Completed',
    });
  });

  test('returns complete setup and history empty states for a new user', async () => {
    dashboardRepository.findGym.mockResolvedValue(null);
    dashboardRepository.findSchedules.mockResolvedValue([]);
    dashboardRepository.findSessionsBetween.mockResolvedValue([]);
    dashboardRepository.findRecentSessions.mockResolvedValue([]);
    dashboardRepository.findOutcomeSessions.mockResolvedValue([]);

    const result = await dashboardService.getDashboard(user, new Date('2026-07-15T20:00:00.000Z'));

    expect(result.gym).toBeNull();
    expect(result.hasSchedule).toBe(false);
    expect(result.today).toMatchObject({ isScheduled: false, status: 'rest', action: null });
    expect(result.recentSessions).toEqual([]);
  });
});
