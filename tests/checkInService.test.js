jest.mock('../models/checkInRepository', () => ({
  withUserLock: jest.fn(),
  findGym: jest.fn(),
  findSchedules: jest.fn(),
  findCompletedSession: jest.fn(),
  findActiveSession: jest.fn(),
  createSession: jest.fn(),
  createLocationSample: jest.fn(),
}));

const repository = require('../models/checkInRepository');
const service = require('../services/checkInService');

const user = { id: 7, timezone: 'UTC' };
const now = new Date('2026-07-13T18:00:00.000Z');
const gym = { id: 4, latitude: '34.0522', longitude: '-118.2437', verification_radius_meters: 150 };
const schedule = [{ weekday: 1, required_minutes: 45, is_active: true }];
const position = { latitude: 34.0522, longitude: -118.2437, accuracy: 15 };
const connection = { name: 'transaction' };

describe('verified gym check-in', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    repository.withUserLock.mockImplementation((_userId, callback) => callback(connection));
    repository.findGym.mockResolvedValue(gym);
    repository.findSchedules.mockResolvedValue(schedule);
    repository.findCompletedSession.mockResolvedValue(null);
    repository.findActiveSession.mockResolvedValue(null);
    repository.createSession.mockResolvedValue({ id: 22, status: 'active', required_minutes: 45 });
  });

  test('creates an active session and initial verified sample for a valid check-in', async () => {
    const result = await service.checkIn(user, position, now);
    expect(result.session).toMatchObject({ id: 22, status: 'active' });
    expect(repository.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7,
        gymId: 4,
        scheduledDate: '2026-07-13',
        requiredMinutes: 45,
      }),
      connection,
    );
    expect(repository.createLocationSample).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 22, accuracy: 15, isWithinGeofence: true }),
      connection,
    );
  });

  test('rejects a position outside the geofence', async () => {
    await expect(
      service.checkIn(user, { latitude: 34.0622, longitude: -118.2437, accuracy: 15 }, now),
    ).rejects.toMatchObject({ code: 'OUTSIDE_GEOFENCE' });
    expect(repository.createSession).not.toHaveBeenCalled();
  });

  test('rejects poor location accuracy before opening a transaction', async () => {
    await expect(service.checkIn(user, { ...position, accuracy: 101 }, now)).rejects.toMatchObject({
      code: 'POOR_ACCURACY',
    });
    expect(repository.withUserLock).not.toHaveBeenCalled();
  });

  test('rejects an unscheduled day in the user timezone', async () => {
    repository.findSchedules.mockResolvedValue([
      { weekday: 2, required_minutes: 45, is_active: true },
    ]);
    await expect(service.checkIn(user, position, now)).rejects.toMatchObject({
      code: 'UNSCHEDULED_DAY',
    });
  });

  test('rejects an already completed workout', async () => {
    repository.findCompletedSession.mockResolvedValue({ id: 12 });
    await expect(service.checkIn(user, position, now)).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });

  test('rejects an existing active session', async () => {
    repository.findActiveSession.mockResolvedValue({ id: 11 });
    await expect(service.checkIn(user, position, now)).rejects.toMatchObject({
      code: 'ACTIVE_SESSION_EXISTS',
    });
  });

  test('rejects a missing gym', async () => {
    repository.findGym.mockResolvedValue(null);
    await expect(service.checkIn(user, position, now)).rejects.toMatchObject({
      code: 'MISSING_GYM',
    });
  });

  test('rejects a missing schedule', async () => {
    repository.findSchedules.mockResolvedValue([]);
    await expect(service.checkIn(user, position, now)).rejects.toMatchObject({
      code: 'MISSING_SCHEDULE',
    });
  });

  test('calculates Haversine distance on the server', () => {
    const distance = service.haversineDistanceMeters(
      { latitude: 34.0522, longitude: -118.2437 },
      { latitude: 34.0532, longitude: -118.2437 },
    );
    expect(distance).toBeGreaterThan(110);
    expect(distance).toBeLessThan(112);
  });
});
