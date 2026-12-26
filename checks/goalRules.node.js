const { test } = require('node:test');
const assert = require('node:assert/strict');
const r = require('../services/goalRules');
const body = {
  title: 'Study',
  action: 'Practice circuits',
  email: 'friend@example.com',
  category: 'study',
  verification: 'timer',
  minutes: '25',
  penalty: '20',
  duration: '30',
  cadence: 'daily',
  deadline: '22:00',
  timezone: 'America/Los_Angeles',
  agree: 'yes',
};
test('suggestion and consent are explicit', () => {
  assert.equal(r.suggest('study'), 'timer');
  assert.equal(r.validateGoal(body, 'me@example.com').penalty, 20);
  assert.throws(() => r.validateGoal({ ...body, agree: 'no' }, 'me@example.com'));
  assert.throws(() => r.validateGoal({ ...body, email: 'me@example.com' }, 'me@example.com'));
  assert.throws(() => r.validateGoal({ ...body, penalty: '101' }, 'me@example.com'));
  assert.throws(() => r.validateGoal({ ...body, timezone: 'Not/AZone' }, 'me@example.com'));
});
test('location requires conservative proximity and accuracy', () => {
  assert.equal(r.checkLocation(34, -118, { latitude: 34, longitude: -118, accuracy: 20 }), true);
  assert.equal(r.checkLocation(34, -118, { latitude: 34, longitude: -118, accuracy: 200 }), false);
  assert.equal(
    r.checkLocation(34, -118, { latitude: 34.01, longitude: -118, accuracy: 20 }),
    false,
  );
  assert.throws(() => r.checkLocation(34, -118, { latitude: '', longitude: -118, accuracy: 20 }));
});
test('invite signature binds goal and nonce', () => {
  const g = { id: 1, invite_nonce: 'unique' };
  const token = r.invitation(g, 'test-secret');
  assert.equal(r.validInvitation(g, token, 'test-secret'), true);
  assert.equal(r.validInvitation({ ...g, id: 2 }, token, 'test-secret'), false);
  assert.equal(r.validInvitation(g, 'bad', 'test-secret'), false);
});
test('reject unsupported image types and invalid bytes', () => {
  assert.equal(r.imageType(Buffer.alloc(20), 'image/jpeg'), null);
  assert.equal(
    r.imageType(Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'image/jpeg'),
    'image/jpeg',
  );
  assert.equal(r.imageType(Buffer.alloc(20), 'image/svg+xml'), null);
});
