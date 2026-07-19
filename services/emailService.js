const accountabilityRepository = require('../models/accountabilityRepository');

const TEMPORARY_CODES = new Set(['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN']);

function classifyFailure(error) {
  const status = Number(error.statusCode || error.status);
  if (
    TEMPORARY_CODES.has(error.code) ||
    status === 408 ||
    status === 425 ||
    status === 429 ||
    status >= 500
  ) {
    return 'temporary';
  }
  return 'permanent';
}

function parseSender(value) {
  const match = /^\s*(?:(.*?)\s*<)?([^<>\s]+@[^<>\s]+)>?\s*$/.exec(value || '');
  if (!match) throw new Error('EMAIL_FROM must be a valid email or Name <email> value.');
  return { name: (match[1] || 'Griv').trim(), email: match[2] };
}

async function sendWithBrevo({ to, template }) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: parseSender(process.env.EMAIL_FROM),
      to: [{ email: to }],
      subject: template.subject,
      textContent: template.text,
      htmlContent: template.html,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerError = new Error(result.message || 'Email provider rejected the message.');
    providerError.statusCode = response.status;
    throw providerError;
  }
  return result.messageId || null;
}

async function deliver({ userId, workoutSessionId, to, type, template }) {
  const logId = await accountabilityRepository.createNotificationLog({
    userId,
    workoutSessionId,
    recipient: to,
    type,
  });
  if (!logId) return { duplicate: true };
  try {
    let providerMessageId = null;
    if (process.env.BREVO_API_KEY) {
      providerMessageId = await sendWithBrevo({ to, template });
    } else if (process.env.NODE_ENV !== 'production') {
      console.warn('[Griv development email]', { to, ...template });
    } else {
      throw new Error('Email delivery is not configured.');
    }
    await accountabilityRepository.finishNotificationLog(logId, {
      status: 'sent',
      providerMessageId,
    });
    return { logId, providerMessageId };
  } catch (error) {
    await accountabilityRepository.finishNotificationLog(logId, {
      status: 'failed',
      errorMessage: error.message.slice(0, 2000),
      failureType: classifyFailure(error),
    });
    throw error;
  }
}

module.exports = { deliver, classifyFailure, parseSender };
