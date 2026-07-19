function safeTimezone(timezone, date = new Date()) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(date);
    return timezone;
  } catch {
    return 'UTC';
  }
}

function localDate(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimezone(timezone, date),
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
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function startOfWeek(dateString) {
  return addDays(dateString, -((weekday(dateString) + 6) % 7));
}

module.exports = { safeTimezone, localDate, addDays, weekday, dateKey, startOfWeek };
