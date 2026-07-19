process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../models/securityRateLimitRepository', () => ({
  consume: jest
    .fn()
    .mockResolvedValue({ attempt_count: 1, reset_at: new Date(Date.now() + 900000) }),
  clear: jest.fn().mockResolvedValue(),
}));

jest.mock('../services/authService', () => ({
  verifyCredentials: jest.fn(),
  registerUser: jest.fn(),
}));
jest.mock('../models/userRepository', () => ({ findUserById: jest.fn() }));
jest.mock('../services/scheduleService', () => ({
  days: [
    { weekday: 1, name: 'Monday' },
    { weekday: 2, name: 'Tuesday' },
    { weekday: 3, name: 'Wednesday' },
    { weekday: 4, name: 'Thursday' },
    { weekday: 5, name: 'Friday' },
    { weekday: 6, name: 'Saturday' },
    { weekday: 0, name: 'Sunday' },
  ],
  getSchedule: jest.fn(),
  saveSchedule: jest.fn(),
}));

const request = require('supertest');
const authService = require('../services/authService');
const userRepository = require('../models/userRepository');
const scheduleService = require('../services/scheduleService');
const createApp = require('../app');

const user = {
  id: 7,
  first_name: 'Ada',
  email: 'ada@example.com',
  timezone: 'America/Los_Angeles',
};
const schedule = scheduleService.days.map((day) => ({
  ...day,
  isActive: day.weekday === 1,
  requiredMinutes: 45,
}));
const validForm = Object.fromEntries(
  scheduleService.days.flatMap(({ weekday }) => [[`minutes_${weekday}`, '45']]),
);

function csrfFrom(response) {
  return response.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
}

async function authenticatedAgent(app) {
  const agent = request.agent(app);
  authService.verifyCredentials.mockResolvedValue(user);
  const login = await agent.get('/login');
  await agent
    .post('/login')
    .type('form')
    .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(login) });
  return agent;
}

describe('weekly schedule routes', () => {
  let app;
  beforeEach(() => {
    jest.clearAllMocks();
    userRepository.findUserById.mockResolvedValue(user);
    scheduleService.getSchedule.mockResolvedValue(schedule);
    app = createApp();
  });

  test('renders all seven days and saves a valid schedule', async () => {
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/schedule/setup');
    expect(form.text).toContain('Monday');
    expect(form.text).toContain('Sunday');
    const response = await agent
      .post('/schedule')
      .type('form')
      .send({
        ...validForm,
        required_1: 'on',
        required_3: 'on',
        minutes_3: '60',
        _csrf: csrfFrom(form),
      });
    expect(response.status).toBe(302);
    expect(scheduleService.saveSchedule).toHaveBeenCalledWith(
      7,
      expect.arrayContaining([
        expect.objectContaining({ weekday: 3, isActive: true, requiredMinutes: 60 }),
      ]),
    );
  });

  test('requires at least one selected day', async () => {
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/schedule/setup');
    const response = await agent
      .post('/schedule')
      .type('form')
      .send({ ...validForm, _csrf: csrfFrom(form) });
    expect(response.status).toBe(422);
    expect(response.text).toContain('Select at least one required workout day.');
    expect(scheduleService.saveSchedule).not.toHaveBeenCalled();
  });

  test('rejects duration outside 15 to 180 minutes', async () => {
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/schedule/edit');
    const response = await agent
      .post('/schedule')
      .type('form')
      .send({ ...validForm, required_1: 'on', minutes_1: '181', _csrf: csrfFrom(form) });
    expect(response.status).toBe(422);
    expect(response.text).toContain('Workout duration must be between 15 and 180 minutes.');
  });

  test('requires authentication', async () => {
    const response = await request(app).get('/schedule/setup');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });
});
