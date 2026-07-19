process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../models/securityRateLimitRepository', () => ({
  consume: jest
    .fn()
    .mockResolvedValue({ attempt_count: 1, reset_at: new Date(Date.now() + 60000) }),
  clear: jest.fn(),
}));

const request = require('supertest');
const createApp = require('../app');

describe('check-in authorization', () => {
  const app = createApp();

  test('redirects unauthorized start-page requests', async () => {
    const response = await request(app).get('/workouts/start');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });

  test('redirects unauthorized check-in submissions before accepting coordinates', async () => {
    const response = await request(app)
      .post('/workouts/start')
      .type('form')
      .send({ latitude: 34, longitude: -118, accuracy: 10 });
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });
});
