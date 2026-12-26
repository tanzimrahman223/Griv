jest.mock('../config/database', () => ({ query: jest.fn() }));
const pool = require('../config/database');
const notifications = require('../services/goalNotifications');
const keys = [
  'BREVO_API_KEY',
  'EMAIL_FROM',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM',
  'GRIV_SMS_ENABLED',
];
const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
const originalFetch = global.fetch;
const notice = {
  id: 1,
  goal_id: 1,
  kind: 'missed',
  first_name: 'Test',
  partner_email: 'friend@example.test',
  partner_phone: '+15551234567',
  partner_sms_consent: true,
};

beforeEach(() => {
  for (const k of keys) delete process.env[k];
  pool.query.mockReset();
  pool.query.mockResolvedValueOnce({ rows: [notice] }).mockResolvedValue({ rows: [] });
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
});
afterEach(() => {
  for (const k of keys) {
    if (old[k] === undefined) delete process.env[k];
    else process.env[k] = old[k];
  }
  global.fetch = originalFetch;
});

test('unconfigured delivery is never marked sent', async () => {
  await notifications.flush();
  expect(global.fetch).not.toHaveBeenCalled();
  expect(pool.query.mock.calls[1][1]).toEqual([1, 'unconfigured']);
});

test('configured SMS uses opted-in phone and records success with test provider', async () => {
  process.env.GRIV_SMS_ENABLED = 'true';
  process.env.TWILIO_ACCOUNT_SID = 'ACtest';
  process.env.TWILIO_AUTH_TOKEN = 'test';
  process.env.TWILIO_FROM = '+15550000000';
  await notifications.flush();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toContain('api.twilio.com');
  expect(options.body.get('To')).toBe(notice.partner_phone);
  expect(options.body.get('Body')).not.toContain('photo');
  expect(pool.query.mock.calls[1][1]).toEqual([1, 'sent']);
});

test('email fallback is used when configured but SMS disabled', async () => {
  process.env.BREVO_API_KEY = 'test';
  process.env.EMAIL_FROM = 'Griv <test@example.test>';
  await notifications.flush();
  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toContain('api.brevo.com');
  expect(JSON.parse(options.body).to[0].email).toBe(notice.partner_email);
  expect(pool.query.mock.calls[1][1]).toEqual([1, 'sent']);
});

test('provider failure is recorded without claiming delivery', async () => {
  process.env.BREVO_API_KEY = 'test';
  process.env.EMAIL_FROM = 'Griv <test@example.test>';
  global.fetch.mockResolvedValue({ ok: false });
  await notifications.flush();
  expect(pool.query.mock.calls[1][1]).toEqual([1, 'failed']);
});
