const scheduleRepository = require('../models/scheduleRepository');

const days = [
  { weekday: 1, name: 'Monday' },
  { weekday: 2, name: 'Tuesday' },
  { weekday: 3, name: 'Wednesday' },
  { weekday: 4, name: 'Thursday' },
  { weekday: 5, name: 'Friday' },
  { weekday: 6, name: 'Saturday' },
  { weekday: 0, name: 'Sunday' },
];

async function getSchedule(userId) {
  const records = await scheduleRepository.findByUserId(userId);
  const byWeekday = new Map(records.map((record) => [record.weekday, record]));
  return days.map((day) => {
    const record = byWeekday.get(day.weekday);
    return {
      ...day,
      isActive: record?.is_active || false,
      requiredMinutes: record?.required_minutes || 45,
    };
  });
}

async function saveSchedule(userId, schedule) {
  if (!schedule.some((day) => day.isActive)) {
    const error = new Error('Select at least one required workout day.');
    error.code = 'SCHEDULE_DAY_REQUIRED';
    throw error;
  }
  await scheduleRepository.replaceForUser(userId, schedule);
}

module.exports = { getSchedule, saveSchedule, days };
