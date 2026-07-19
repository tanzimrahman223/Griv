jest.mock('../config/database', () => ({ query: jest.fn() }));

const pool = require('../config/database');
const userRepository = require('../models/userRepository');
const workoutSessionRepository = require('../models/workoutSessionRepository');
const dashboardRepository = require('../models/dashboardRepository');
const gymRepository = require('../models/gymRepository');
const activeWorkoutRepository = require('../models/activeWorkoutRepository');
const accountabilityRepository = require('../models/accountabilityRepository');

describe('repositories', () => {
  beforeEach(() => pool.query.mockReset());

  test('normalizes user input and sends values separately from SQL', async () => {
    pool.query.mockResolvedValue({ rows: [{ id: 1, email: 'athlete@example.com' }] });

    await userRepository.createUser({
      firstName: ' Ada ',
      lastName: ' Lovelace ',
      email: 'ATHLETE@example.com',
      passwordHash: 'a-secure-bcrypt-hash',
      timezone: 'UTC',
    });

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('VALUES ($1, $2, lower($3), $4, $5)'),
      ['Ada', 'Lovelace', 'ATHLETE@example.com', 'a-secure-bcrypt-hash', 'UTC'],
    );
  });

  test('scopes workout lookup by both session and user id', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    await workoutSessionRepository.findSessionForUser(42, 7);

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('id = $1 AND user_id = $2'),
      [42, 7],
    );
  });

  test('scopes dashboard history and limit by parameters', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    await dashboardRepository.findRecentSessions(7, 5);

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE workout_sessions.user_id = $1'),
      [7, 5],
    );
  });

  test('scopes gym updates by both gym and user id', async () => {
    pool.query.mockResolvedValue({ rows: [] });
    const gym = { name: 'Gym', address: '1 Main', latitude: 34, longitude: -118, radius: 150 };
    await gymRepository.update(9, 7, gym);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND user_id = $2'),
      [9, 7, 'Gym', '1 Main', 34, -118, 150],
    );
  });

  test('scopes abandonment by both session and user id', async () => {
    pool.query.mockResolvedValue({ rows: [] });
    await activeWorkoutRepository.abandon(22, 7);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('id = $1 AND user_id = $2'),
      [22, 7],
    );
  });

  test('scopes partner removal to the authenticated user id', async () => {
    pool.query.mockResolvedValue({ rowCount: 0 });
    await accountabilityRepository.remove(7);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('WHERE user_id = $1'), [7]);
  });
});
