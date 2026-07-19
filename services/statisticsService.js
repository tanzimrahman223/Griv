const { addDays, dateKey, localDate, startOfWeek, weekday } = require('../utils/dateUtils');

function scheduledDates(schedules, timezone, today) {
  const active = schedules.filter((schedule) => schedule.is_active);
  if (!active.length) return [];
  const earliest = active.map((item) => localDate(new Date(item.created_at), timezone)).sort()[0];
  const dates = [];
  for (let date = earliest; date <= today; date = addDays(date, 1)) {
    if (
      active.some(
        (item) =>
          Number(item.weekday) === weekday(date) &&
          date >= localDate(new Date(item.created_at), timezone),
      )
    ) {
      dates.push(date);
    }
  }
  return dates;
}

function calculate({ schedules, sessions, timezone, now = new Date() }) {
  const today = localDate(now, timezone);
  const requiredDates = scheduledDates(schedules, timezone, today);
  const completedDates = new Set(
    sessions
      .filter((item) => item.status === 'completed')
      .map((item) => dateKey(item.scheduled_date)),
  );
  let currentStreak = 0;
  let longestStreak = 0;
  for (const date of requiredDates) {
    if (completedDates.has(date)) {
      currentStreak += 1;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else if (date < today) {
      currentStreak = 0;
    }
  }
  const countable = requiredDates.filter((date) => date < today || completedDates.has(date));
  const scheduledCompleted = countable.filter((date) => completedDates.has(date)).length;
  const weekStart = startOfWeek(today);
  const monthStart = `${today.slice(0, 7)}-01`;
  const completedThisWeek = [...completedDates].filter(
    (date) => date >= weekStart && date <= today,
  ).length;
  const completedThisMonth = [...completedDates].filter(
    (date) => date >= monthStart && date <= today,
  ).length;
  const totalVerifiedSeconds = sessions.reduce(
    (sum, item) => sum + Math.max(0, Number(item.verified_seconds) || 0),
    0,
  );
  return {
    currentStreak,
    longestStreak,
    completedThisWeek,
    completedThisMonth,
    completionPercentage: countable.length
      ? Math.round((scheduledCompleted / countable.length) * 100)
      : 0,
    totalVerifiedMinutes: Math.floor(totalVerifiedSeconds / 60),
  };
}

module.exports = { calculate, scheduledDates };
