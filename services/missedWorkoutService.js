const repository = require('../models/missedWorkoutRepository');
const { addDays, dateKey, localDate, weekday } = require('../utils/dateUtils');
const accountabilityRepository = require('../models/accountabilityRepository');
const accountabilityService = require('./accountabilityService');

function buildObligations(schedules, timezone, endDate) {
  const active = schedules.filter((schedule) => schedule.is_active);
  if (!active.length) return [];
  const starts = active.map((schedule) => localDate(new Date(schedule.created_at), timezone));
  const firstDate = starts.sort()[0];
  const obligations = [];
  for (let date = firstDate; date <= endDate; date = addDays(date, 1)) {
    const schedule = active.find(
      (item) =>
        Number(item.weekday) === weekday(date) &&
        date >= localDate(new Date(item.created_at), timezone),
    );
    if (schedule) obligations.push({ date, requiredMinutes: Number(schedule.required_minutes) });
  }
  return obligations;
}

async function markForUser(user, now = new Date()) {
  const today = localDate(now, user.timezone);
  const endDate = addDays(today, -1);
  const schedules = await repository.findSchedules(user.id);
  const obligations = buildObligations(schedules, user.timezone, endDate);
  if (!obligations.length) return 0;
  const inserted = await repository.markForUser(user.id, obligations[0].date, endDate, obligations);
  const partner = await accountabilityRepository.findByUserId(user.id);
  if (partner?.invitation_status === 'accepted') {
    const sessions = await repository.findDeliverableMissed(user.id);
    for (const session of sessions) {
      try {
        await accountabilityService.notifyWorkoutMissed({
          user,
          partner,
          session,
          date: dateKey(session.scheduled_date),
        });
      } catch (error) {
        console.error('Workout-missed notification failed', {
          code: error.code || 'EMAIL_DELIVERY_ERROR',
        });
      }
    }
  }
  return inserted;
}

async function markAllUsers(now = new Date()) {
  const users = await repository.listUsers();
  let inserted = 0;
  for (const user of users) inserted += await markForUser(user, now);
  return { users: users.length, inserted, runAt: dateKey(now) };
}

module.exports = { buildObligations, markForUser, markAllUsers };
