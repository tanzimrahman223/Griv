const statisticsService = require('../services/statisticsService');

const created = new Date('2026-06-01T12:00:00Z');
const schedules = [1, 3, 5].map((weekday) => ({ weekday, is_active: true, created_at: created }));
const session = (date, status = 'completed', seconds = 1800) => ({
  scheduled_date: date,
  status,
  verified_seconds: seconds,
});

describe('statisticsService', () => {
  test('rest days preserve streaks and a past missed day resets the current streak', () => {
    const result = statisticsService.calculate({
      schedules,
      sessions: [
        session('2026-07-06'),
        session('2026-07-08'),
        session('2026-07-10'),
        session('2026-07-15'),
        session('2026-07-17'),
      ],
      timezone: 'UTC',
      now: new Date('2026-07-18T12:00:00Z'),
    });
    expect(result.currentStreak).toBe(2);
    expect(result.longestStreak).toBe(3);
  });

  test('an unfinished scheduled today is pending and does not break the streak', () => {
    const result = statisticsService.calculate({
      schedules,
      sessions: [session('2026-07-15')],
      timezone: 'UTC',
      now: new Date('2026-07-17T12:00:00Z'),
    });
    expect(result.currentStreak).toBe(1);
  });

  test('uses the user timezone to decide whether a day has ended', () => {
    const monday = [{ weekday: 1, is_active: true, created_at: new Date('2026-07-01T00:00:00Z') }];
    const now = new Date('2026-07-07T01:00:00Z');
    expect(statisticsService.scheduledDates(monday, 'America/Los_Angeles', '2026-07-06')).toContain(
      '2026-07-06',
    );
    const result = statisticsService.calculate({
      schedules: monday,
      sessions: [],
      timezone: 'America/Los_Angeles',
      now,
    });
    expect(result.completionPercentage).toBe(0);
    expect(result.currentStreak).toBe(0);
  });

  test('calculates period totals, percentage, and verified minutes', () => {
    const result = statisticsService.calculate({
      schedules,
      sessions: [
        session('2026-07-13', 'completed', 3600),
        session('2026-07-15', 'completed', 1800),
      ],
      timezone: 'UTC',
      now: new Date('2026-07-18T12:00:00Z'),
    });
    expect(result.completedThisWeek).toBe(2);
    expect(result.completedThisMonth).toBe(2);
    expect(result.totalVerifiedMinutes).toBe(90);
    expect(result.completionPercentage).toBeGreaterThan(0);
  });
});
