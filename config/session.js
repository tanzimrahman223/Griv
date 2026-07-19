const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const pool = require('./database');

const PgSession = connectPgSimple(session);

function createSessionMiddleware() {
  const isProduction = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';
  const secret = process.env.SESSION_SECRET || 'development-only-session-secret-change-me';
  if (isProduction && secret.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters in production.');
  }

  const options = {
    name: 'griv.sid',
    secret,
    resave: false,
    saveUninitialized: false,
    proxy: isProduction,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      priority: 'high',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  };

  if (!isTest) {
    options.store = new PgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true });
  }

  return session(options);
}

module.exports = createSessionMiddleware;
