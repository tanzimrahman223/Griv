const requiredInProduction = ['DATABASE_URL', 'SESSION_SECRET', 'CRON_SECRET', 'APP_URL'];

function validateSecret(name, minimumLength = 32) {
  if ((process.env[name] || '').length < minimumLength) {
    throw new Error(`${name} must contain at least ${minimumLength} characters.`);
  }
}

function validateEnvironment() {
  if (process.env.NODE_ENV !== 'production') return;

  const missing = requiredInProduction.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  validateSecret('SESSION_SECRET');
  validateSecret('CRON_SECRET');
  const appUrl = new URL(process.env.APP_URL || '');
  if (appUrl.protocol !== 'https:') throw new Error('APP_URL must use HTTPS in production.');
  const databaseUrl = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol.');
  }
  if (process.env.BREVO_API_KEY && !process.env.EMAIL_FROM) {
    throw new Error('EMAIL_FROM is required when BREVO_API_KEY is configured.');
  }
  if (
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED &&
    !['true', 'false'].includes(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED)
  ) {
    throw new Error('DATABASE_SSL_REJECT_UNAUTHORIZED must be true or false.');
  }
  const trustProxy = process.env.TRUST_PROXY || '1';
  if (!/^\d+$/.test(trustProxy) || Number(trustProxy) < 1 || Number(trustProxy) > 10) {
    throw new Error('TRUST_PROXY must be an integer between 1 and 10.');
  }
}

module.exports = { validateEnvironment };
