process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../config/database', () => ({
  query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
}));

const request = require('supertest');
const createApp = require('../app');

describe('application foundation', () => {
  const app = createApp();

  test('GET / renders the Griv landing page', async () => {
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Earn your distractions.');
    expect(response.text).toContain('Griv');
  });

  test('GET /health returns service status', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'griv', database: 'connected' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  test('unknown routes render the 404 page', async () => {
    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.text).toContain('Page not found.');
  });
});
