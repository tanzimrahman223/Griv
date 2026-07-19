const cronAuthentication = require('../middleware/cronAuthentication');

describe('cronAuthentication', () => {
  const original = process.env.CRON_SECRET;
  afterAll(() => {
    process.env.CRON_SECRET = original;
  });

  test('rejects requests without the configured bearer secret', () => {
    process.env.CRON_SECRET = 'a-secure-cron-secret-at-least-32-characters';
    const json = jest.fn();
    const response = { status: jest.fn(() => ({ json })) };
    cronAuthentication({ get: () => '' }, response, jest.fn());
    expect(response.status).toHaveBeenCalledWith(401);
  });

  test('allows a matching bearer secret', () => {
    process.env.CRON_SECRET = 'a-secure-cron-secret-at-least-32-characters';
    const next = jest.fn();
    cronAuthentication(
      { get: () => `Bearer ${process.env.CRON_SECRET}` },
      { status: jest.fn() },
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });
});
