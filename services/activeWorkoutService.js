const repository = require('../models/activeWorkoutRepository');
const { haversineDistanceMeters, MAX_ACCURACY_METERS } = require('./checkInService');

const MAX_SAMPLE_GAP_SECONDS = 45;

function workoutState(session, geofenceStatus = 'unknown') {
  const requiredSeconds = Number(session.required_minutes) * 60;
  const verifiedSeconds = Number(session.verified_seconds);
  const formatDuration = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
  };
  return {
    id: session.id,
    gymName: session.gym_name,
    gymAddress: session.gym_address,
    requiredSeconds,
    verifiedSeconds,
    verifiedDisplay: formatDuration(verifiedSeconds),
    requiredDisplay: formatDuration(requiredSeconds),
    progressPercentage: requiredSeconds
      ? Math.min(100, Math.floor((verifiedSeconds / requiredSeconds) * 100))
      : 0,
    status: session.status,
    geofenceStatus,
    isActive: session.status === 'active',
    completionUrl: session.status === 'completed' ? `/workouts/${session.id}/completed` : null,
  };
}

async function getSession(userId, sessionId) {
  const session = await repository.findSession(sessionId, userId);
  if (!session) {
    const error = new Error('Workout session not found.');
    error.status = 404;
    throw error;
  }
  const lastSample = await repository.findLastSample(sessionId);
  const geofenceStatus = lastSample
    ? lastSample.is_within_geofence
      ? 'inside'
      : Number(lastSample.accuracy_meters) > MAX_ACCURACY_METERS
        ? 'poor_accuracy'
        : 'outside'
    : 'unknown';
  return { session, state: workoutState(session, geofenceStatus) };
}

function verifiedIntervalSeconds(previousSample, currentTime, currentIsValid) {
  if (!previousSample?.is_within_geofence || !currentIsValid) return 0;
  const gapSeconds = Math.floor(
    (currentTime.getTime() - new Date(previousSample.recorded_at).getTime()) / 1000,
  );
  if (gapSeconds <= 0 || gapSeconds > MAX_SAMPLE_GAP_SECONDS) return 0;
  return gapSeconds;
}

async function submitSample(userId, sessionId, position, now = new Date()) {
  return repository.withSessionLock(sessionId, userId, async (connection, session) => {
    if (session.status !== 'active') {
      const error = new Error('This workout is no longer active.');
      error.code = 'SESSION_NOT_ACTIVE';
      throw error;
    }
    const distance = haversineDistanceMeters(
      { latitude: position.latitude, longitude: position.longitude },
      { latitude: Number(session.gym_latitude), longitude: Number(session.gym_longitude) },
    );
    const accuracyValid = position.accuracy <= MAX_ACCURACY_METERS;
    const isWithinGeofence =
      accuracyValid && distance <= Number(session.verification_radius_meters);
    const previousSample = await repository.findLastSample(sessionId, connection);
    const secondsToAdd = verifiedIntervalSeconds(previousSample, now, isWithinGeofence);

    await repository.insertSample(
      {
        sessionId,
        latitude: position.latitude,
        longitude: position.longitude,
        accuracy: position.accuracy,
        distance,
        recordedAt: now,
        isWithinGeofence,
      },
      connection,
    );
    const updated = await repository.addVerifiedSeconds(
      sessionId,
      secondsToAdd,
      now,
      { latitude: position.latitude, longitude: position.longitude },
      connection,
    );
    const geofenceStatus = !accuracyValid
      ? 'poor_accuracy'
      : isWithinGeofence
        ? 'inside'
        : 'outside';
    return workoutState({ ...session, ...updated }, geofenceStatus);
  });
}

async function complete(userId, sessionId, now = new Date()) {
  return repository.withSessionLock(sessionId, userId, async (connection, session) => {
    if (session.status === 'completed') {
      const error = new Error('This workout is already completed.');
      error.code = 'ALREADY_COMPLETED';
      throw error;
    }
    if (session.status !== 'active') {
      const error = new Error('This workout can no longer be modified.');
      error.code = 'IMMUTABLE_SESSION';
      throw error;
    }
    if (Number(session.verified_seconds) < Number(session.required_minutes) * 60) {
      const error = new Error('The required verified workout time has not been reached.');
      error.code = 'COMPLETION_NOT_ELIGIBLE';
      throw error;
    }
    return repository.completeSession(sessionId, now, connection);
  });
}

async function abandon(userId, sessionId) {
  const session = await repository.abandon(sessionId, userId);
  if (!session) {
    const error = new Error('Active workout not found.');
    error.status = 404;
    throw error;
  }
  return session;
}

module.exports = {
  getSession,
  submitSample,
  abandon,
  complete,
  verifiedIntervalSeconds,
  MAX_SAMPLE_GAP_SECONDS,
};
