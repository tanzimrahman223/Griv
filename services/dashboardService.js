const dashboardRepository = require('../models/dashboardRepository');
const statisticsService = require('./statisticsService');

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function localDate(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function asUtcDate(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`);
}

function addDays(dateString, days) {
  const date = asUtcDate(dateString);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekday(dateString) {
  return asUtcDate(dateString).getUTCDay();
}

function dateKey(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function weekDates(today) {
  const mondayOffset = (weekday(today) + 6) % 7;
  const monday = addDays(today, -mondayOffset);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

function latestSessionForDate(sessions, date) {
  return sessions.find((session) => dateKey(session.scheduled_date) === date) || null;
}

function formatRecentSession(session) {
  const verifiedMinutes = Math.floor(Number(session.verified_seconds) / 60);
  return {
    id: session.id,
    date: dateKey(session.scheduled_date),
    gymName: session.gym_name,
    requiredMinutes: session.required_minutes,
    verifiedMinutes,
    status: session.status,
    statusLabel: session.status.charAt(0).toUpperCase() + session.status.slice(1),
  };
}

async function getDashboard(user, now = new Date()) {
  let timezone = user.timezone || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(now);
  } catch {
    timezone = 'UTC';
  }

  const today = localDate(now, timezone);
  const dates = weekDates(today);
  const historyStart = addDays(today, -365);
  const [gym, schedules, sessions, recentSessions, outcomeSessions] = await Promise.all([
    dashboardRepository.findGym(user.id),
    dashboardRepository.findSchedules(user.id),
    dashboardRepository.findSessionsBetween(user.id, historyStart, dates[6]),
    dashboardRepository.findRecentSessions(user.id, 5),
    dashboardRepository.findOutcomeSessions(user.id),
  ]);

  const activeSchedules = schedules.filter((item) => item.is_active);
  const scheduleByDay = new Map(schedules.map((item) => [item.weekday, item]));
  const todaySchedule = scheduleByDay.get(weekday(today));
  const todaySession = latestSessionForDate(sessions, today);
  const isScheduled = Boolean(todaySchedule?.is_active);
  const todayStatus = todaySession?.status || (isScheduled ? 'pending' : 'rest');
  const scheduledWeekDates = dates.filter((date) => scheduleByDay.get(weekday(date))?.is_active);
  const completedDates = new Set(
    sessions
      .filter((item) => item.status === 'completed')
      .map((item) => dateKey(item.scheduled_date)),
  );
  const scheduledCompleted = scheduledWeekDates.filter((date) => completedDates.has(date)).length;
  const completedThisWeek = new Set(
    sessions
      .filter((item) => item.status === 'completed' && dates.includes(dateKey(item.scheduled_date)))
      .map((item) => dateKey(item.scheduled_date)),
  ).size;
  const weeklyPercentage = scheduledWeekDates.length
    ? Math.min(100, Math.round((scheduledCompleted / scheduledWeekDates.length) * 100))
    : 0;
  const statistics = statisticsService.calculate({
    schedules,
    sessions: outcomeSessions,
    timezone,
    now,
  });

  return {
    greeting: `Welcome, ${user.first_name}.`,
    today: {
      date: today,
      isScheduled,
      requiredMinutes: isScheduled ? todaySchedule.required_minutes : null,
      status: todayStatus,
      statusLabel: {
        pending: 'Ready to begin',
        active: 'Workout active',
        completed: 'Completed',
        abandoned: 'Abandoned',
        invalid: 'Verification failed',
        missed: 'Missed',
        rest: 'Recovery day',
      }[todayStatus],
      action:
        isScheduled && gym && ['pending', 'abandoned', 'invalid'].includes(todayStatus)
          ? { label: 'Begin workout', href: '/workouts/start' }
          : todayStatus === 'active'
            ? { label: 'Resume workout', href: `/workouts/${todaySession.id}` }
            : null,
    },
    metrics: {
      currentStreak: statistics.currentStreak,
      completedThisWeek,
      weeklyPercentage,
      scheduledThisWeek: scheduledWeekDates.length,
    },
    gym,
    hasSchedule: activeSchedules.length > 0,
    schedule: dates.map((date) => {
      const item = scheduleByDay.get(weekday(date));
      const session = latestSessionForDate(sessions, date);
      return {
        date,
        day: dayNames[weekday(date)].slice(0, 3),
        isToday: date === today,
        isScheduled: Boolean(item?.is_active),
        requiredMinutes: item?.is_active ? item.required_minutes : null,
        status: session?.status || (item?.is_active ? 'scheduled' : 'rest'),
      };
    }),
    recentSessions: recentSessions.map(formatRecentSession),
  };
}

module.exports = { getDashboard };
