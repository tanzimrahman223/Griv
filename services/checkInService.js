const checkInRepository = require('../models/checkInRepository');

const MAX_ACCURACY_METERS = 100;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function haversineDistanceMeters(first, second) {
  const earthRadiusMeters = 6371000;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.latitude)) *
      Math.cos(toRadians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function localDateDetails(date, timezone) {
  let safeTimezone = timezone || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: safeTimezone }).format(date);
  } catch {
    safeTimezone = 'UTC';
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const weekday = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[values.weekday];
  return { date: `${values.year}-${values.month}-${values.day}`, weekday };
}

function eligibilityError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function evaluateEligibility({ gym, schedules, completedSession, activeSession, dateDetails }) {
  if (!gym) throw eligibilityError('MISSING_GYM', 'Select a gym before starting a workout.');
  const activeSchedules = schedules.filter((item) => item.is_active);
  if (!activeSchedules.length)
    throw eligibilityError('MISSING_SCHEDULE', 'Create a workout schedule before checking in.');
  const todaySchedule = activeSchedules.find((item) => item.weekday === dateDetails.weekday);
  if (!todaySchedule)
    throw eligibilityError('UNSCHEDULED_DAY', 'Today is not a required workout day.');
  if (completedSession)
    throw eligibilityError('ALREADY_COMPLETED', 'Today’s required workout is already complete.');
  if (activeSession)
    throw eligibilityError('ACTIVE_SESSION_EXISTS', 'You already have an active workout.');
  return todaySchedule;
}

async function getStartContext(user, now = new Date()) {
  const dateDetails = localDateDetails(now, user.timezone);
  const [gym, schedules, completedSession, activeSession] = await Promise.all([
    checkInRepository.findGym(user.id),
    checkInRepository.findSchedules(user.id),
    checkInRepository.findCompletedSession(user.id, dateDetails.date),
    checkInRepository.findActiveSession(user.id),
  ]);
  try {
    const todaySchedule = evaluateEligibility({
      gym,
      schedules,
      completedSession,
      activeSession,
      dateDetails,
    });
    return {
      eligible: true,
      gym,
      todaySchedule,
      date: dateDetails.date,
      maxAccuracyMeters: MAX_ACCURACY_METERS,
    };
  } catch (error) {
    return {
      eligible: false,
      gym,
      blocker: error.message,
      blockerCode: error.code,
      date: dateDetails.date,
      maxAccuracyMeters: MAX_ACCURACY_METERS,
    };
  }
}

async function checkIn(user, position, now = new Date()) {
  if (position.accuracy > MAX_ACCURACY_METERS) {
    throw eligibilityError(
      'POOR_ACCURACY',
      `Location accuracy must be ${MAX_ACCURACY_METERS} meters or better.`,
    );
  }
  const dateDetails = localDateDetails(now, user.timezone);

  return checkInRepository.withUserLock(user.id, async (connection) => {
    const gym = await checkInRepository.findGym(user.id, connection);
    const schedules = await checkInRepository.findSchedules(user.id, connection);
    const completedSession = await checkInRepository.findCompletedSession(
      user.id,
      dateDetails.date,
      connection,
    );
    const activeSession = await checkInRepository.findActiveSession(user.id, connection);
    const todaySchedule = evaluateEligibility({
      gym,
      schedules,
      completedSession,
      activeSession,
      dateDetails,
    });
    const distance = haversineDistanceMeters(
      { latitude: position.latitude, longitude: position.longitude },
      { latitude: Number(gym.latitude), longitude: Number(gym.longitude) },
    );
    if (distance > gym.verification_radius_meters) {
      throw eligibilityError(
        'OUTSIDE_GEOFENCE',
        `You are ${Math.round(distance)} meters from the gym and outside its verification radius.`,
      );
    }

    const session = await checkInRepository.createSession(
      {
        userId: user.id,
        gymId: gym.id,
        scheduledDate: dateDetails.date,
        requiredMinutes: todaySchedule.required_minutes,
        latitude: position.latitude,
        longitude: position.longitude,
      },
      connection,
    );
    await checkInRepository.createLocationSample(
      {
        sessionId: session.id,
        latitude: position.latitude,
        longitude: position.longitude,
        accuracy: position.accuracy,
        distance,
        isWithinGeofence: true,
      },
      connection,
    );
    return { session, distance };
  });
}

module.exports = { getStartContext, checkIn, haversineDistanceMeters, MAX_ACCURACY_METERS };
