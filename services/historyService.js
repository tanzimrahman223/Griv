const repository = require('../models/historyRepository');
const statisticsService = require('./statisticsService');
const { dateKey, localDate, weekday } = require('../utils/dateUtils');

const ALLOWED_STATUSES = ['completed', 'missed', 'abandoned', 'invalid'];
const PAGE_SIZE = 10;

function formatTimestamp(value, timezone) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function isScheduled(date, schedules, timezone) {
  return schedules.some(
    (item) =>
      item.is_active &&
      Number(item.weekday) === weekday(date) &&
      date >= localDate(new Date(item.created_at), timezone),
  );
}

async function getHistory(user, query = {}, now = new Date()) {
  const selectedStatus = ALLOWED_STATUSES.includes(query.status) ? query.status : '';
  const requestedPage = Number.parseInt(query.page, 10);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const statuses = selectedStatus ? [selectedStatus] : ALLOWED_STATUSES;
  const [total, rows, schedules, allSessions] = await Promise.all([
    repository.count(user.id, statuses),
    repository.findPage(user.id, statuses, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    repository.findSchedules(user.id),
    repository.findAllSessions(user.id),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const timezone = user.timezone || 'UTC';
  return {
    sessions: rows.map((row) => {
      const date = dateKey(row.scheduled_date);
      return {
        ...row,
        dateLabel: new Intl.DateTimeFormat('en-US', {
          timeZone: 'UTC',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }).format(new Date(`${date}T12:00:00Z`)),
        scheduleLabel: isScheduled(date, schedules, timezone) ? 'Scheduled' : 'Unscheduled',
        verifiedMinutes: Math.floor(Number(row.verified_seconds) / 60),
        startLabel: formatTimestamp(row.started_at, timezone),
        completionLabel: formatTimestamp(row.completed_at, timezone),
        gymLabel: row.gym_name || 'No gym recorded',
        statusLabel: row.status[0].toUpperCase() + row.status.slice(1),
      };
    }),
    statistics: statisticsService.calculate({ schedules, sessions: allSessions, timezone, now }),
    filters: ALLOWED_STATUSES,
    selectedStatus,
    pagination: {
      page: Math.min(page, totalPages),
      totalPages,
      hasPrevious: page > 1,
      hasNext: page < totalPages,
      previous: page - 1,
      next: page + 1,
    },
  };
}

module.exports = { ALLOWED_STATUSES, PAGE_SIZE, getHistory, isScheduled };
