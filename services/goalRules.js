const crypto = require('node:crypto');

const METHODS = ['photo', 'location', 'timer', 'partner'];
const CATEGORIES = ['study', 'fitness', 'skill', 'work', 'personal', 'other'];

function suggest(category) {
  return (
    { study: 'timer', fitness: 'photo', skill: 'photo', work: 'timer', personal: 'partner' }[
      category
    ] || 'photo'
  );
}

function fail(message) {
  throw Object.assign(new Error(message), { status: 422 });
}

function textValue(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail('Fill in the required fields.');
  return value.trim();
}

function integer(value, min, max) {
  if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max)
    fail('Choose a value within the allowed range.');
  return Number(value);
}

function coordinate(value, max) {
  if (value === undefined || value === null || String(value).trim() === '')
    fail('Set the verification location.');
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n) > max) fail('Invalid coordinates.');
  return n;
}

function validateGoal(body, userEmail) {
  const title = textValue(body.title, 120);
  const action = textValue(body.action, 500);
  const email = textValue(body.email, 320).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email === userEmail.toLowerCase())
    fail('Invite a different person with a valid email.');
  if (!CATEGORIES.includes(body.category) || !METHODS.includes(body.verification))
    fail('Choose a category and verification method.');
  if (
    !['daily', 'weekdays'].includes(body.cadence) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.deadline)
  )
    fail('Choose a schedule and deadline.');
  if (body.agree !== 'yes') fail('Agree to the verification and points rules.');
  try {
    new Intl.DateTimeFormat('en', { timeZone: body.timezone || 'UTC' });
  } catch {
    fail('Invalid time zone.');
  }
  return {
    title,
    action,
    email,
    category: body.category,
    verification: body.verification,
    minutes: integer(body.minutes || '25', 1, 480),
    penalty: integer(body.penalty, 1, 100),
    duration: integer(body.duration, body.cadence === 'weekdays' ? 3 : 1, 365),
    cadence: body.cadence,
    deadline: body.deadline,
    timezone: body.timezone || 'UTC',
    latitude: body.verification === 'location' ? coordinate(body.latitude, 90) : null,
    longitude: body.verification === 'location' ? coordinate(body.longitude, 180) : null,
  };
}

function checkLocation(targetLat, targetLon, body) {
  const lat = coordinate(body.latitude, 90);
  const lon = coordinate(body.longitude, 180);
  const accuracy = Number(body.accuracy);
  if (!Number.isFinite(accuracy) || accuracy <= 0) fail('Location accuracy is unavailable.');
  const rad = (n) => (n * Math.PI) / 180;
  const a =
    Math.sin(rad(lat - targetLat) / 2) ** 2 +
    Math.cos(rad(targetLat)) * Math.cos(rad(lat)) * Math.sin(rad(lon - targetLon) / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  return accuracy <= 100 && distance + accuracy <= 150;
}

function imageType(data, type) {
  if (!Buffer.isBuffer(data) || data.length < 12 || data.length > 1024 * 1024) return null;
  if (type === 'image/jpeg' && data[0] === 255 && data[1] === 216 && data[2] === 255) return type;
  if (
    type === 'image/png' &&
    data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return type;
  if (
    type === 'image/webp' &&
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  )
    return type;
  return null;
}

function invitation(goal, secret = process.env.SESSION_SECRET) {
  if (!secret) throw new Error('SESSION_SECRET is required for invitations.');
  return crypto
    .createHmac('sha256', secret)
    .update(goal.id + ':' + goal.invite_nonce)
    .digest('hex');
}

function validInvitation(goal, token, secret) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return false;
  return crypto.timingSafeEqual(Buffer.from(invitation(goal, secret)), Buffer.from(token));
}

module.exports = {
  suggest,
  validateGoal,
  checkLocation,
  imageType,
  invitation,
  validInvitation,
  fail,
};
