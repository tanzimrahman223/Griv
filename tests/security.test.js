process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

const request = require('supertest');
const express = require('express');
const createApp = require('../app');
const errorHandler = require('../middleware/errorHandler');
const requestSecurity = require('../middleware/requestSecurity');

describe('HTTP security controls', () => {
  const app = createApp();

  test('sets a functional CSP and privacy headers without blocking Google Maps', async () => {
    const response = await request(app).get('/');
    const csp = response.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("script-src 'self' https://maps.googleapis.com https://maps.gstatic.com");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain('https://places.googleapis.com');
    expect(response.headers['permissions-policy']).toContain('geolocation=(self)');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
  });

  test('rejects request bodies over ten kilobytes', async () => {
    const response = await request(app)
      .post('/login')
      .set('Content-Type', 'application/json')
      .send({ padding: 'x'.repeat(11 * 1024) });
    expect(response.status).toBe(413);
  });

  test('rejects browser state changes without a CSRF token', async () => {
    const response = await request(app).post('/logout');
    expect(response.status).toBe(403);
  });

  test('does not expose internal error messages or full errors', async () => {
    const isolated = express();
    isolated.use(requestSecurity);
    isolated.get('/failure', (_request, _response, next) => {
      const error = new Error('database password is secret');
      error.code = 'TEST_FAILURE';
      next(error);
    });
    isolated.use(errorHandler);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(isolated).get('/failure').set('Accept', 'application/json');
    expect(response.status).toBe(500);
    expect(response.body.error).toBe('Internal server error');
    expect(JSON.stringify(response.body)).not.toContain('database password');
    expect(console.error).toHaveBeenCalledWith(
      'request_failed',
      expect.not.objectContaining({ message: expect.anything() }),
    );
    console.error.mockRestore();
  });
});
