process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../services/authService', () => ({
  registerUser: jest.fn(),
  verifyCredentials: jest.fn(),
}));
jest.mock('../models/userRepository', () => ({
  createUser: jest.fn(),
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(),
}));
jest.mock('../services/dashboardService', () => ({ getDashboard: jest.fn() }));
jest.mock('../services/missedWorkoutService', () => ({ markForUser: jest.fn() }));
jest.mock('../models/securityRateLimitRepository', () => ({
  consume: jest
    .fn()
    .mockResolvedValue({ attempt_count: 1, reset_at: new Date(Date.now() + 900000) }),
  clear: jest.fn().mockResolvedValue(),
}));

const request = require('supertest');
const authService = require('../services/authService');
const userRepository = require('../models/userRepository');
const dashboardService = require('../services/dashboardService');
const createApp = require('../app');

const user = {
  id: 7,
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'ada@example.com',
  timezone: 'UTC',
};
const validRegistration = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  password: 'SecureTraining1',
  passwordConfirmation: 'SecureTraining1',
};
const dashboard = {
  greeting: 'Welcome, Ada.',
  today: {
    date: '2026-07-18',
    isScheduled: false,
    requiredMinutes: null,
    status: 'rest',
    statusLabel: 'Recovery day',
    action: null,
  },
  metrics: {
    currentStreak: 0,
    completedThisWeek: 0,
    weeklyPercentage: 0,
    scheduledThisWeek: 0,
  },
  gym: null,
  hasSchedule: false,
  schedule: Array.from({ length: 7 }, (_, index) => ({
    date: `2026-07-${13 + index}`,
    day: 'Day',
    isToday: false,
    isScheduled: false,
    requiredMinutes: null,
    status: 'rest',
  })),
  recentSessions: [],
};

function csrfFrom(response) {
  const match = response.text.match(/name="_csrf" value="([a-f0-9]+)"/);
  if (!match) throw new Error('CSRF token not found');
  return match[1];
}

describe('authentication', () => {
  let app;

  beforeEach(() => {
    jest.clearAllMocks();
    userRepository.findUserById.mockResolvedValue(user);
    dashboardService.getDashboard.mockResolvedValue(dashboard);
    app = createApp();
  });

  test('successful registration creates and logs in the user', async () => {
    const agent = request.agent(app);
    authService.registerUser.mockResolvedValue(user);
    const form = await agent.get('/register');
    const response = await agent
      .post('/register')
      .type('form')
      .send({ ...validRegistration, _csrf: csrfFrom(form) });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');
    expect(authService.registerUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ada@example.com' }),
    );
    expect((await agent.get('/dashboard')).status).toBe(200);
  });

  test('invalid registration is rejected without creating a user', async () => {
    const agent = request.agent(app);
    const form = await agent.get('/register');
    const response = await agent
      .post('/register')
      .type('form')
      .send({
        ...validRegistration,
        password: 'short',
        passwordConfirmation: 'different',
        _csrf: csrfFrom(form),
      });

    expect(response.status).toBe(422);
    expect(response.text).toContain('Passwords must match.');
    expect(authService.registerUser).not.toHaveBeenCalled();
  });

  test('duplicate email returns a safe conflict message', async () => {
    const agent = request.agent(app);
    authService.registerUser.mockRejectedValue(
      Object.assign(new Error('duplicate'), { code: '23505' }),
    );
    const form = await agent.get('/register');
    const response = await agent
      .post('/register')
      .type('form')
      .send({ ...validRegistration, _csrf: csrfFrom(form) });

    expect(response.status).toBe(409);
    expect(response.text).toContain('An account with that email already exists.');
    expect(response.text).not.toContain('23505');
  });

  test('successful login regenerates authentication state', async () => {
    const agent = request.agent(app);
    authService.verifyCredentials.mockResolvedValue(user);
    const form = await agent.get('/login');
    const response = await agent
      .post('/login')
      .type('form')
      .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(form) });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');
    expect((await agent.get('/dashboard')).text).toContain('Welcome, Ada.');
  });

  test('incorrect password returns a generic error', async () => {
    const agent = request.agent(app);
    authService.verifyCredentials.mockResolvedValue(null);
    const form = await agent.get('/login');
    const response = await agent
      .post('/login')
      .type('form')
      .send({ email: user.email, password: 'IncorrectPassword1', _csrf: csrfFrom(form) });

    expect(response.status).toBe(401);
    expect(response.text).toContain('Email or password is incorrect.');
  });

  test('protected routes redirect guests to login', async () => {
    const response = await request(app).get('/dashboard');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });

  test('logout destroys the authenticated session', async () => {
    const agent = request.agent(app);
    authService.verifyCredentials.mockResolvedValue(user);
    const loginForm = await agent.get('/login');
    await agent
      .post('/login')
      .type('form')
      .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(loginForm) });
    const dashboard = await agent.get('/dashboard');
    const response = await agent
      .post('/logout')
      .type('form')
      .send({ _csrf: csrfFrom(dashboard) });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/?loggedOut=1');
    expect((await agent.get('/dashboard')).headers.location).toBe('/login');
  });
});
