describe('production session configuration', () => {
  const originalEnvironment = { ...process.env };
  afterEach(() => {
    process.env = { ...originalEnvironment };
    jest.resetModules();
    jest.clearAllMocks();
  });

  test('uses proxy-aware HTTPS-only cookies and PostgreSQL storage', () => {
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'production-session-secret-at-least-32-characters';
    const session = jest.fn((options) => options);
    jest.doMock('express-session', () => session);
    const Store = jest.fn();
    jest.doMock('connect-pg-simple', () => () => Store);
    jest.doMock('../config/database', () => ({ query: jest.fn() }));
    const createSessionMiddleware = require('../config/session');
    const options = createSessionMiddleware();
    expect(options).toMatchObject({
      name: 'griv.sid',
      proxy: true,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure: true, priority: 'high' },
    });
    expect(Store).toHaveBeenCalledWith(
      expect.objectContaining({ tableName: 'user_sessions', createTableIfMissing: true }),
    );
  });
});
