function write(level, event, fields = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  if (process.env.NODE_ENV === 'production') {
    const output = JSON.stringify(entry);
    if (level === 'error') console.error(output);
    else console.warn(output);
    return;
  }
  if (level === 'error') console.error(event, fields);
  else console.warn(event, fields);
}

module.exports = {
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields),
};
