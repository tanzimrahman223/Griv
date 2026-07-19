const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const { haversineDistanceMeters } = require('../services/checkInService');
const statisticsService = require('../services/statisticsService');

describe('security and timezone edges', () => {
  test('CSRF rejects missing and mismatched tokens', () => {
    const missingNext = jest.fn();
    verifyCsrfToken({ session: {}, body: {} }, {}, missingNext);
    expect(missingNext).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));

    const mismatchNext = jest.fn();
    verifyCsrfToken(
      { session: { csrfToken: 'a'.repeat(64) }, body: { _csrf: 'b'.repeat(64) } },
      {},
      mismatchNext,
    );
    expect(mismatchNext).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });

  test('CSRF creates one stable token per session and accepts it', () => {
    const request = { session: {}, body: {} };
    const response = { locals: {} };
    provideCsrfToken(request, response, jest.fn());
    const token = response.locals.csrfToken;
    provideCsrfToken(request, response, jest.fn());
    expect(response.locals.csrfToken).toBe(token);
    request.body._csrf = token;
    const next = jest.fn();
    verifyCsrfToken(request, response, next);
    expect(next).toHaveBeenCalledWith();
  });

  test('Haversine handles identical points and a known long distance', () => {
    expect(
      haversineDistanceMeters(
        { latitude: 34.0522, longitude: -118.2437 },
        { latitude: 34.0522, longitude: -118.2437 },
      ),
    ).toBe(0);
    const losAngelesToNewYork = haversineDistanceMeters(
      { latitude: 34.0522, longitude: -118.2437 },
      { latitude: 40.7128, longitude: -74.006 },
    );
    expect(losAngelesToNewYork).toBeGreaterThan(3_900_000);
    expect(losAngelesToNewYork).toBeLessThan(4_000_000);
  });

  test('DST transition does not turn the local Sunday into Monday early', () => {
    const mondaySchedule = [
      { weekday: 1, is_active: true, created_at: new Date('2026-01-01T00:00:00Z') },
    ];
    const result = statisticsService.calculate({
      schedules: mondaySchedule,
      sessions: [],
      timezone: 'America/Los_Angeles',
      now: new Date('2026-03-09T06:30:00Z'),
    });
    expect(result.currentStreak).toBe(0);
    expect(result.completedThisWeek).toBe(0);
  });
});
