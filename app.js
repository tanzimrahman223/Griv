const path = require('path');
const express = require('express');
const helmet = require('helmet');
const passport = require('passport');
const createSessionMiddleware = require('./config/session');
const configurePassport = require('./config/passport');
const webRoutes = require('./routes/webRoutes');
const goalRoutes = require('./routes/goalRoutes');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const gymRoutes = require('./routes/gymRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const checkInRoutes = require('./routes/checkInRoutes');
const activeWorkoutRoutes = require('./routes/activeWorkoutRoutes');
const historyRoutes = require('./routes/historyRoutes');
const accountabilityRoutes = require('./routes/accountabilityRoutes');
const cronRoutes = require('./routes/cronRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const locationPrivacyRoutes = require('./routes/locationPrivacyRoutes');
const exposeViewLocals = require('./middleware/exposeViewLocals');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');
const requestSecurity = require('./middleware/requestSecurity');
const requestLogger = require('./middleware/requestLogger');

function createApp() {
  const app = express();

  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', Number.parseInt(process.env.TRUST_PROXY || '1', 10));
  }

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  const cspDirectives = {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    frameSrc: ["'none'"],
    formAction: ["'self'"],
    scriptSrc: ["'self'", 'https://maps.googleapis.com', 'https://maps.gstatic.com'],
    scriptSrcAttr: ["'none'"],
    styleSrc: [
      "'self'",
      "'unsafe-inline'",
      'https://fonts.googleapis.com',
      'https://cdn.jsdelivr.net',
    ],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:', 'https://maps.googleapis.com', 'https://maps.gstatic.com'],
    connectSrc: [
      "'self'",
      'https://maps.googleapis.com',
      'https://maps.gstatic.com',
      'https://places.googleapis.com',
    ],
  };
  if (process.env.NODE_ENV === 'production') cspDirectives.upgradeInsecureRequests = [];

  app.use(
    helmet({
      contentSecurityPolicy: { directives: cspDirectives },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(requestSecurity);
  app.use(requestLogger);
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));
  app.use(express.json({ limit: '10kb' }));
  app.use(
    express.static(path.join(__dirname, 'public'), {
      dotfiles: 'deny',
      index: false,
      etag: true,
      maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
    }),
  );
  app.use(createSessionMiddleware());
  configurePassport(passport);
  app.use(passport.initialize());
  app.use(passport.session());
  app.use(exposeViewLocals);

  app.use('/goals', goalRoutes);
  app.use('/', webRoutes);
  app.use('/', authRoutes);
  app.use('/', gymRoutes);
  app.use('/', scheduleRoutes);
  app.use('/', checkInRoutes);
  app.use('/', activeWorkoutRoutes);
  app.use('/', historyRoutes);
  app.use('/', accountabilityRoutes);
  app.use('/', settingsRoutes);
  app.use('/', locationPrivacyRoutes);
  app.use('/internal/cron', cronRoutes);
  app.use('/health', healthRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
