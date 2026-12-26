const pool = require('../config/database');
const rules = require('./goalRules');
const { parseSender } = require('./emailService');

async function deliver(n) {
  const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const invitation = n.kind === 'invite';
  const url = invitation
    ? base +
      '/goals/invite/' +
      n.goal_id +
      '/' +
      rules.invitation({ id: n.goal_id, invite_nonce: n.invite_nonce })
    : base + '/goals';
  const subject = invitation
    ? 'Griv: accountability invitation'
    : n.kind === 'review'
      ? 'Griv: proof needs your review'
      : 'Griv: a commitment was not verified';
  const message = invitation
    ? n.first_name +
      ' invited you to be their accountability partner. Review and accept here: ' +
      url
    : n.first_name +
      ' has ' +
      (n.kind === 'review' ? 'submitted proof for review.' : 'an unverified daily commitment.') +
      ' Open Griv: ' +
      url;
  if (
    !invitation &&
    process.env.GRIV_SMS_ENABLED === 'true' &&
    n.partner_sms_consent &&
    n.partner_phone &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM
  ) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const response = await fetch(
      'https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json',
      {
        method: 'POST',
        headers: {
          Authorization:
            'Basic ' + Buffer.from(sid + ':' + process.env.TWILIO_AUTH_TOKEN).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          From: process.env.TWILIO_FROM,
          To: n.partner_phone,
          Body: message,
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw new Error('SMS provider failed.');
    return 'sent';
  }
  if (process.env.BREVO_API_KEY && process.env.EMAIL_FROM) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: parseSender(process.env.EMAIL_FROM),
        to: [{ email: n.partner_email }],
        subject,
        textContent: message,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Email provider failed.');
    return 'sent';
  }
  return 'unconfigured';
}

async function flush() {
  // Claim once; do not blindly retry possibly delivered provider calls.
  const { rows } = await pool.query(`WITH candidate AS (
    SELECT n.id FROM griv_notices n JOIN griv_goals g ON g.id=n.goal_id
    WHERE n.status='pending' AND ((n.kind='invite' AND g.status='invited') OR (n.kind<>'invite' AND g.status IN ('active','finished')))
    ORDER BY n.id LIMIT 20 FOR UPDATE OF n SKIP LOCKED
  ), claimed AS (UPDATE griv_notices n SET status='sending' FROM candidate c WHERE n.id=c.id RETURNING n.*)
  SELECT c.*,g.partner_email,g.partner_phone,g.partner_sms_consent,g.invite_nonce,u.first_name
  FROM claimed c JOIN griv_goals g ON g.id=c.goal_id JOIN users u ON u.id=g.user_id`);
  for (const n of rows) {
    let status;
    try {
      status = await deliver(n);
    } catch {
      status = 'failed';
    }
    await pool.query(
      "UPDATE griv_notices SET status=$2,sent_at=CASE WHEN $2='sent' THEN now() ELSE NULL END WHERE id=$1",
      [n.id, status],
    );
  }
}

module.exports = { flush };
