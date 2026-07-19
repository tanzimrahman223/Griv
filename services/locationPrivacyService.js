const repository = require('../models/locationPrivacyRepository');

function dateLabel(value) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium' }).format(
    new Date(`${String(value).slice(0, 10)}T12:00:00Z`),
  );
}

async function list(userId) {
  const rows = await repository.findSessions(userId);
  return rows.map((row) => ({ ...row, dateLabel: dateLabel(row.scheduled_date) }));
}

async function detail(user, sessionId) {
  const session = await repository.findSession(user.id, sessionId);
  if (!session) {
    const error = new Error('Workout location data not found.');
    error.status = 404;
    throw error;
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: user.timezone || 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return {
    ...session,
    dateLabel: dateLabel(session.scheduled_date),
    samples: session.samples.map((sample) => ({
      ...sample,
      recordedLabel: formatter.format(new Date(sample.recorded_at)),
      latitude: Number(sample.latitude).toFixed(6),
      longitude: Number(sample.longitude).toFixed(6),
    })),
  };
}

async function remove(userId, sessionId, sampleId) {
  const session = await repository.findSession(userId, sessionId);
  if (!session) return false;
  if (session.status === 'active') {
    const error = new Error('Samples cannot be removed while workout verification is active.');
    error.code = 'ACTIVE_SESSION';
    error.status = 409;
    throw error;
  }
  return repository.deleteSample(userId, sessionId, sampleId);
}

module.exports = { list, detail, remove, cleanupExpired: repository.cleanupExpired };
