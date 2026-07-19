jest.mock('../models/activeWorkoutRepository', () => ({
  withSessionLock: jest.fn(),
  findSession: jest.fn(),
  findLastSample: jest.fn(),
  insertSample: jest.fn(),
  addVerifiedSeconds: jest.fn(),
  completeSession: jest.fn(),
  abandon: jest.fn(),
}));

const repository = require('../models/activeWorkoutRepository');
const service = require('../services/activeWorkoutService');

const connection = { transaction: true };
const session = {
  id: 22,
  user_id: 7,
  required_minutes: 45,
  verified_seconds: 120,
  status: 'active',
  gym_name: 'Iron House',
  gym_address: '10 Main St',
  gym_latitude: '34.0522',
  gym_longitude: '-118.2437',
  verification_radius_meters: 150,
};
const validPosition = { latitude: 34.0522, longitude: -118.2437, accuracy: 15 };
const now = new Date('2026-07-18T18:00:30.000Z');

describe('active workout verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    repository.withSessionLock.mockImplementation((_sessionId, _userId, callback) =>
      callback(connection, session),
    );
    repository.findLastSample.mockResolvedValue({
      recorded_at: '2026-07-18T18:00:00.000Z',
      is_within_geofence: true,
      accuracy_meters: 15,
    });
    repository.addVerifiedSeconds.mockImplementation(async (_id, seconds) => ({
      id: 22,
      required_minutes: 45,
      verified_seconds: 120 + seconds,
      status: 'active',
    }));
  });

  test('accumulates time between consecutive valid samples', async () => {
    const state = await service.submitSample(7, 22, validPosition, now);
    expect(repository.addVerifiedSeconds).toHaveBeenCalledWith(
      22,
      30,
      now,
      { latitude: validPosition.latitude, longitude: validPosition.longitude },
      connection,
    );
    expect(repository.insertSample).toHaveBeenCalledWith(
      expect.objectContaining({ isWithinGeofence: true }),
      connection,
    );
    expect(state.verifiedSeconds).toBe(150);
    expect(state.geofenceStatus).toBe('inside');
  });

  test('pauses when leaving the geofence', async () => {
    const state = await service.submitSample(
      7,
      22,
      { latitude: 34.0622, longitude: -118.2437, accuracy: 15 },
      now,
    );
    expect(repository.addVerifiedSeconds).toHaveBeenCalledWith(
      22,
      0,
      now,
      { latitude: 34.0622, longitude: -118.2437 },
      connection,
    );
    expect(repository.insertSample).toHaveBeenCalledWith(
      expect.objectContaining({ isWithinGeofence: false }),
      connection,
    );
    expect(state.geofenceStatus).toBe('outside');
  });

  test('does not count the first interval when returning to the geofence', async () => {
    repository.findLastSample.mockResolvedValue({
      recorded_at: '2026-07-18T18:00:00.000Z',
      is_within_geofence: false,
      accuracy_meters: 15,
    });
    const state = await service.submitSample(7, 22, validPosition, now);
    expect(repository.addVerifiedSeconds).toHaveBeenCalledWith(
      22,
      0,
      now,
      { latitude: validPosition.latitude, longitude: validPosition.longitude },
      connection,
    );
    expect(state.geofenceStatus).toBe('inside');
  });

  test('stores poor-accuracy samples but pauses verified time', async () => {
    const state = await service.submitSample(7, 22, { ...validPosition, accuracy: 101 }, now);
    expect(repository.insertSample).toHaveBeenCalledWith(
      expect.objectContaining({ accuracy: 101, isWithinGeofence: false }),
      connection,
    );
    expect(repository.addVerifiedSeconds).toHaveBeenCalledWith(
      22,
      0,
      now,
      { latitude: validPosition.latitude, longitude: validPosition.longitude },
      connection,
    );
    expect(state.geofenceStatus).toBe('poor_accuracy');
  });

  test('does not count a gap longer than 45 seconds', async () => {
    repository.findLastSample.mockResolvedValue({
      recorded_at: '2026-07-18T17:59:00.000Z',
      is_within_geofence: true,
      accuracy_meters: 15,
    });
    await service.submitSample(7, 22, validPosition, now);
    expect(repository.addVerifiedSeconds).toHaveBeenCalledWith(
      22,
      0,
      now,
      { latitude: validPosition.latitude, longitude: validPosition.longitude },
      connection,
    );
  });

  test('abandons only the user-owned active workout', async () => {
    repository.abandon.mockResolvedValue({ id: 22, status: 'abandoned' });
    await expect(service.abandon(7, 22)).resolves.toEqual({ id: 22, status: 'abandoned' });
    expect(repository.abandon).toHaveBeenCalledWith(22, 7);
  });

  test('resumes from stored server state after reopening', async () => {
    repository.findSession.mockResolvedValue(session);
    repository.findLastSample.mockResolvedValue({ is_within_geofence: true, accuracy_meters: 15 });
    const result = await service.getSession(7, 22);
    expect(result.state).toMatchObject({
      id: 22,
      verifiedSeconds: 120,
      verifiedDisplay: '02:00',
      isActive: true,
      geofenceStatus: 'inside',
    });
  });

  test('rejects samples for immutable completed sessions', async () => {
    repository.withSessionLock.mockImplementation((_sessionId, _userId, callback) =>
      callback(connection, { ...session, status: 'completed' }),
    );
    await expect(service.submitSample(7, 22, validPosition, now)).rejects.toMatchObject({
      code: 'SESSION_NOT_ACTIVE',
    });
    expect(repository.insertSample).not.toHaveBeenCalled();
  });

  test('rejects an early completion attempt', async () => {
    await expect(service.complete(7, 22, now)).rejects.toMatchObject({
      code: 'COMPLETION_NOT_ELIGIBLE',
    });
    expect(repository.completeSession).not.toHaveBeenCalled();
  });

  test('completes an eligible session using stored verified seconds', async () => {
    const eligible = { ...session, verified_seconds: 2700 };
    repository.withSessionLock.mockImplementation((_sessionId, _userId, callback) =>
      callback(connection, eligible),
    );
    repository.completeSession.mockResolvedValue({ id: 22, status: 'completed' });
    await expect(service.complete(7, 22, now)).resolves.toMatchObject({ status: 'completed' });
    expect(repository.completeSession).toHaveBeenCalledWith(22, now, connection);
  });

  test('rejects repeated completion attempts', async () => {
    repository.withSessionLock.mockImplementation((_sessionId, _userId, callback) =>
      callback(connection, { ...session, status: 'completed', verified_seconds: 2700 }),
    );
    await expect(service.complete(7, 22, now)).rejects.toMatchObject({
      code: 'ALREADY_COMPLETED',
    });
  });
});
