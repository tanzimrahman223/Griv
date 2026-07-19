describe('production environment validation', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    jest.resetModules();
  });

  function validEnvironment() {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgres://user:password@db.example/griv';
    process.env.SESSION_SECRET = 'session-secret-with-at-least-32-characters';
    process.env.CRON_SECRET = 'cron-secret-with-at-least-32-characters-value';
    process.env.APP_URL = 'https://griv.example';
  }

  test('rejects short production secrets', () => {
    validEnvironment();
    process.env.SESSION_SECRET = 'short';
    const { validateEnvironment } = require('../config/env');
    expect(validateEnvironment).toThrow('SESSION_SECRET must contain at least 32 characters');
  });

  test('requires an HTTPS public application URL', () => {
    validEnvironment();
    process.env.APP_URL = 'http://griv.example';
    const { validateEnvironment } = require('../config/env');
    expect(validateEnvironment).toThrow('APP_URL must use HTTPS');
  });

  test('accepts a complete production security configuration', () => {
    validEnvironment();
    const { validateEnvironment } = require('../config/env');
    expect(validateEnvironment).not.toThrow();
  });

  test('rejects an unsafe proxy trust value', () => {
    validEnvironment();
    process.env.TRUST_PROXY = 'all';
    const { validateEnvironment } = require('../config/env');
    expect(validateEnvironment).toThrow('TRUST_PROXY must be an integer between 1 and 10');
  });
});
