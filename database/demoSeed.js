require('dotenv').config();
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const pool = require('../config/database');
const { addDays, localDate, weekday } = require('../utils/dateUtils');

const DEMO_EMAIL = 'demo@griv.local';
const DEMO_PASSWORD = 'DemoTraining1!';
const DEMO_TIMEZONE = 'America/Los_Angeles';

function assertDemoEnvironment() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Demo data can only be changed when NODE_ENV=development.');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  if (
    process.env.PRODUCTION_DATABASE_URL &&
    process.env.DATABASE_URL === process.env.PRODUCTION_DATABASE_URL
  ) {
    throw new Error('Demo data cannot use PRODUCTION_DATABASE_URL.');
  }
}

function demoPlan(now = new Date()) {
  const today = localDate(now, DEMO_TIMEZONE);
  const todayWeekday = weekday(today);
  const activeWeekdays = new Set([todayWeekday, (todayWeekday + 2) % 7, (todayWeekday + 4) % 7]);
  const historyDates = [];
  for (let offset = 1; historyDates.length < 6; offset += 1) {
    const date = addDays(today, -offset);
    if (activeWeekdays.has(weekday(date))) historyDates.push(date);
  }
  const statuses = ['completed', 'completed', 'missed', 'completed', 'abandoned', 'completed'];
  return {
    today,
    activeWeekdays,
    sessions: historyDates.map((date, index) => ({ date, status: statuses[index] })),
  };
}

async function seedDemo(now = new Date()) {
  assertDemoEnvironment();
  const plan = demoPlan(now);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM users WHERE email = $1', [DEMO_EMAIL]);
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    const userResult = await client.query(
      `INSERT INTO users
        (first_name, last_name, email, password_hash, timezone,
         completion_emails_enabled, missed_emails_enabled, location_sample_retention_days)
       VALUES ($1, $2, $3, $4, $5, true, true, 90) RETURNING id`,
      ['Demo', 'Athlete', DEMO_EMAIL, passwordHash, DEMO_TIMEZONE],
    );
    const userId = userResult.rows[0].id;
    const gymResult = await client.query(
      `INSERT INTO gyms
        (user_id, name, address, latitude, longitude, verification_radius_meters)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [userId, 'Griv Demo Gym', '100 Training Way, Los Angeles, CA', 34.052235, -118.243683, 150],
    );
    const gymId = gymResult.rows[0].id;

    for (let day = 0; day < 7; day += 1) {
      await client.query(
        `INSERT INTO workout_schedules (user_id, weekday, required_minutes, is_active)
         VALUES ($1, $2, $3, $4)`,
        [userId, day, 45, plan.activeWeekdays.has(day)],
      );
    }

    const sessions = [];
    for (const item of plan.sessions) {
      const startedAt = item.status === 'missed' ? null : new Date(`${item.date}T18:00:00.000Z`);
      const completedAt =
        item.status === 'completed' ? new Date(`${item.date}T18:45:00.000Z`) : null;
      const verifiedSeconds =
        item.status === 'completed' ? 2700 : item.status === 'abandoned' ? 720 : 0;
      const result = await client.query(
        `INSERT INTO workout_sessions
          (user_id, gym_id, scheduled_date, started_at, completed_at, required_minutes,
           verified_seconds, status, starting_latitude, starting_longitude,
           ending_latitude, ending_longitude)
         VALUES ($1, $2, $3, $4, $5, 45, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          userId,
          gymId,
          item.date,
          startedAt,
          completedAt,
          verifiedSeconds,
          item.status,
          startedAt ? 34.052235 : null,
          startedAt ? -118.243683 : null,
          completedAt ? 34.052235 : null,
          completedAt ? -118.243683 : null,
        ],
      );
      const session = { ...item, id: result.rows[0].id, startedAt, completedAt };
      sessions.push(session);
      if (startedAt) {
        await client.query(
          `INSERT INTO location_samples
            (workout_session_id, latitude, longitude, accuracy_meters,
             distance_from_gym_meters, recorded_at, is_within_geofence)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [session.id, 34.052235, -118.243683, 12, 0, startedAt],
        );
      }
      if (completedAt) {
        await client.query(
          `INSERT INTO location_samples
            (workout_session_id, latitude, longitude, accuracy_meters,
             distance_from_gym_meters, recorded_at, is_within_geofence)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [session.id, 34.052235, -118.243683, 9, 0, completedAt],
        );
      }
    }

    const tokenDigest = crypto.createHash('sha256').update('griv-demo-invitation').digest('hex');
    await client.query(
      `INSERT INTO accountability_partners
        (user_id, name, email, invitation_token, invitation_status, invitation_expires_at)
       VALUES ($1, $2, $3, $4, 'accepted', $5)`,
      [
        userId,
        'Demo Partner',
        'partner@example.test',
        tokenDigest,
        new Date(now.getTime() + 86400000 * 30),
      ],
    );

    const latestCompleted = sessions.find((session) => session.status === 'completed');
    await client.query(
      `INSERT INTO notification_logs
        (user_id, workout_session_id, recipient_email, notification_type, status, sent_at)
       VALUES ($1, $2, $3, 'workout_completed', 'sent', $4)`,
      [userId, latestCompleted.id, 'partner@example.test', latestCompleted.completedAt],
    );
    await client.query('COMMIT');
    return { email: DEMO_EMAIL, today: plan.today, sessions: sessions.length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  try {
    const result = await seedDemo();
    console.warn('Griv demo data created.', result);
  } catch (error) {
    console.error('Demo seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

if (require.main === module) run();

module.exports = {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  assertDemoEnvironment,
  demoPlan,
  seedDemo,
};
