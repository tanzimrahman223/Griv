process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../models/securityRateLimitRepository', () => ({
  consume: jest
    .fn()
    .mockResolvedValue({ attempt_count: 1, reset_at: new Date(Date.now() + 60000) }),
  clear: jest.fn(),
}));

jest.mock('../services/authService', () => ({
  verifyCredentials: jest.fn(),
  registerUser: jest.fn(),
}));
jest.mock('../models/userRepository', () => ({ findUserById: jest.fn() }));
jest.mock('../services/activeWorkoutService', () => ({
  getSession: jest.fn(),
  submitSample: jest.fn(),
  abandon: jest.fn(),
}));
jest.mock('../services/completionService', () => ({
  notifyCompletion: jest.fn(),
  getCompletion: jest.fn(),
}));

const request = require('supertest');
const authService = require('../services/authService');
const userRepository = require('../models/userRepository');
const activeWorkoutService = require('../services/activeWorkoutService');
const completionService = require('../services/completionService');
const createApp = require('../app');

const user = { id: 7, first_name: 'Ada', email: 'ada@example.com', timezone: 'UTC' };
const workout = {
  state: {
    id: 22,
    gymName: 'Iron House',
    gymAddress: '10 Main',
    requiredDisplay: '45:00',
    verifiedDisplay: '02:00',
    progressPercentage: 4,
    status: 'active',
    geofenceStatus: 'inside',
    isActive: true,
  },
};

function csrfFrom(response) {
  return response.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
}

describe('active workout routes', () => {
  test('requires authentication for completion', async () => {
    const app = createApp();
    const response = await request(app).post('/workouts/22/complete');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });

  test('rejects elapsed-time and other tampered sample fields', async () => {
    userRepository.findUserById.mockResolvedValue(user);
    authService.verifyCredentials.mockResolvedValue(user);
    activeWorkoutService.getSession.mockResolvedValue(workout);
    const app = createApp();
    const agent = request.agent(app);
    const login = await agent.get('/login');
    await agent
      .post('/login')
      .type('form')
      .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(login) });
    const page = await agent.get('/workouts/22');
    const response = await agent.post('/workouts/22/samples').send({
      _csrf: csrfFrom(page),
      latitude: 34,
      longitude: -118,
      accuracy: 10,
      elapsedSeconds: 5000,
    });

    expect(response.status).toBe(422);
    expect(response.body.error).toBe('Unexpected location sample data.');
    expect(activeWorkoutService.submitSample).not.toHaveBeenCalled();
  });

  test('dispatches the deduplicated notification when a sample completes the workout', async () => {
    userRepository.findUserById.mockResolvedValue(user);
    authService.verifyCredentials.mockResolvedValue(user);
    activeWorkoutService.getSession.mockResolvedValue(workout);
    activeWorkoutService.submitSample.mockResolvedValue({
      ...workout.state,
      status: 'completed',
      completionUrl: '/workouts/22/completed',
    });
    completionService.notifyCompletion.mockResolvedValue({ id: 22, status: 'completed' });
    const app = createApp();
    const agent = request.agent(app);
    const login = await agent.get('/login');
    await agent
      .post('/login')
      .type('form')
      .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(login) });
    const page = await agent.get('/workouts/22');
    const response = await agent.post('/workouts/22/samples').send({
      _csrf: csrfFrom(page),
      latitude: 34,
      longitude: -118,
      accuracy: 10,
    });
    expect(response.status).toBe(200);
    expect(completionService.notifyCompletion).toHaveBeenCalledWith(user, '22');
  });
});
