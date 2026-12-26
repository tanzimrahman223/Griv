const crypto = require('node:crypto');
const pool = require('../config/database');
const rules = require('./goalRules');

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function create(user, body) {
  const g = rules.validateGoal(body, user.email);
  return transaction(async (c) => {
    // Serialize goal creation for each user and limit active commitments.
    await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]);
    const {
      rows: [count],
    } = await c.query(
      "SELECT count(*) AS n FROM griv_goals WHERE user_id=$1 AND status IN ('invited','active')",
      [user.id],
    );
    if (Number(count.n) >= 10) rules.fail('Finish or cancel a commitment before creating another.');
    const {
      rows: [recent],
    } = await c.query(
      "SELECT count(*) AS n FROM griv_goals WHERE user_id=$1 AND created_at>now()-interval '24 hours'",
      [user.id],
    );
    if (Number(recent.n) >= 10) rules.fail('Daily invitation limit reached. Try again tomorrow.');
    const {
      rows: [goal],
    } = await c.query(
      'INSERT INTO griv_goals(user_id,partner_email,invite_nonce,title,daily_action,category,verification,minutes,penalty,duration,cadence,deadline,timezone,latitude,longitude) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *',
      [
        user.id,
        g.email,
        crypto.randomBytes(24).toString('hex'),
        g.title,
        g.action,
        g.category,
        g.verification,
        g.minutes,
        g.penalty,
        g.duration,
        g.cadence,
        g.deadline,
        g.timezone,
        g.latitude,
        g.longitude,
      ],
    );
    await c.query("INSERT INTO griv_notices(goal_id,kind) VALUES($1,'invite')", [goal.id]);
    return goal;
  });
}

async function getInvite(id, token) {
  const {
    rows: [goal],
  } = await pool.query(
    "SELECT g.*,u.first_name FROM griv_goals g JOIN users u ON u.id=g.user_id WHERE g.id=$1 AND g.status='invited' AND g.created_at > now()-interval '14 days'",
    [id],
  );
  if (!goal || !rules.validInvitation(goal, token))
    rules.fail('This invitation is invalid or expired.');
  return goal;
}

async function respond(id, token, user, body) {
  return transaction(async (c) => {
    const {
      rows: [g],
    } = await c.query(
      "SELECT * FROM griv_goals WHERE id=$1 AND status='invited' AND created_at > now()-interval '14 days' FOR UPDATE",
      [id],
    );
    if (
      !g ||
      !rules.validInvitation(g, token) ||
      g.partner_email !== user.email ||
      String(g.user_id) === String(user.id)
    )
      rules.fail('Open the invitation using the invited account.');
    if (body.decision === 'decline') {
      await c.query("UPDATE griv_goals SET status='declined' WHERE id=$1", [id]);
      return;
    }
    if (body.decision !== 'accept' || body.consent !== 'yes')
      rules.fail('Accept the partner responsibilities first.');
    const phone = String(body.phone || '').trim();
    const sms = body.sms === 'yes';
    if (sms && !/^\+[1-9]\d{6,14}$/.test(phone))
      rules.fail('Enter a phone number in international format, such as +15551234567.');
    await c.query(
      "UPDATE griv_goals SET status='active',partner_id=$2,partner_phone=$3,partner_sms_consent=$4,accepted_at=now() WHERE id=$1",
      [id, user.id, sms ? phone : null, sms],
    );
    // Start on the next local day, so the first day is never truncated.
    await c.query(
      `INSERT INTO griv_tasks(goal_id,task_date,opens_at,due_at)
      SELECT g.id,d::date,d AT TIME ZONE g.timezone,(d::date+g.deadline) AT TIME ZONE g.timezone
      FROM griv_goals g CROSS JOIN LATERAL generate_series(
        ((now() AT TIME ZONE g.timezone)::date+1)::timestamp,
        ((now() AT TIME ZONE g.timezone)::date+g.duration)::timestamp,interval '1 day') d
      WHERE g.id=$1 AND (g.cadence='daily' OR extract(isodow from d)<6)`,
      [id],
    );
  });
}

async function dashboard(userId) {
  const [goals, tasks, reviews, ranking, notices, partnerships] = await Promise.all([
    pool.query(
      `SELECT g.*,p.first_name AS partner_name,
      (SELECT count(*) FROM griv_tasks t WHERE t.goal_id=g.id AND t.status='verified') AS verified,
      (SELECT count(*) FROM griv_tasks t WHERE t.goal_id=g.id AND t.status IN ('verified','missed','rejected')) AS resolved
      FROM griv_goals g LEFT JOIN users p ON p.id=g.partner_id WHERE g.user_id=$1 ORDER BY g.created_at DESC`,
      [userId],
    ),
    pool.query(
      `SELECT t.id,t.status,t.task_date,t.due_at,t.timer_started_at,t.note,g.title,g.daily_action,g.verification,g.minutes,g.penalty,g.timezone
      FROM griv_tasks t JOIN griv_goals g ON g.id=t.goal_id WHERE g.user_id=$1 AND t.opens_at<=now()
      AND (t.due_at>now() OR t.status='review' OR t.task_date >= (now() AT TIME ZONE g.timezone)::date-6)
      ORDER BY t.task_date DESC,t.id LIMIT 60`,
      [userId],
    ),
    pool.query(
      `SELECT t.id,t.status,t.note,t.evidence_type,t.task_date,g.title,g.daily_action,u.first_name FROM griv_tasks t JOIN griv_goals g ON g.id=t.goal_id JOIN users u ON u.id=g.user_id WHERE g.partner_id=$1 AND t.status='review' AND g.status='active' ORDER BY t.submitted_at`,
      [userId],
    ),
    pool.query(
      `WITH friends AS (SELECT $1::bigint AS id UNION SELECT partner_id FROM griv_goals WHERE user_id=$1 AND partner_id IS NOT NULL AND status IN ('active','finished') UNION SELECT user_id FROM griv_goals WHERE partner_id=$1 AND status IN ('active','finished'))
      SELECT u.id,u.first_name,u.last_name, GREATEST(0,1000+COALESCE(sum(t.points),0)) AS points,
      count(t.id) FILTER (WHERE t.status='verified') AS completed,
      count(t.id) FILTER (WHERE t.status IN ('verified','missed','rejected')) AS resolved
      FROM friends f JOIN users u ON u.id=f.id LEFT JOIN griv_goals g ON g.user_id=u.id LEFT JOIN griv_tasks t ON t.goal_id=g.id
      GROUP BY u.id ORDER BY points DESC, u.id`,
      [userId],
    ),
    pool.query(
      `SELECT n.kind,n.status,n.created_at,g.title FROM griv_notices n JOIN griv_goals g ON g.id=n.goal_id WHERE g.user_id=$1 ORDER BY n.id DESC LIMIT 12`,
      [userId],
    ),
    pool.query(
      "SELECT g.id,g.title,g.partner_sms_consent,u.first_name FROM griv_goals g JOIN users u ON u.id=g.user_id WHERE g.partner_id=$1 AND g.status='active'",
      [userId],
    ),
  ]);
  return {
    goals: goals.rows,
    tasks: tasks.rows,
    reviews: reviews.rows,
    ranking: ranking.rows,
    notices: notices.rows,
    partnerships: partnerships.rows,
  };
}

async function mutateTask(userId, id, action, body, evidence) {
  return transaction(async (c) => {
    const {
      rows: [t],
    } = await c.query(
      `SELECT t.*,g.user_id,g.partner_id,g.status AS goal_status,g.verification,g.latitude,g.longitude,g.penalty,g.minutes,
      now()>=t.opens_at AND now()<t.due_at AS open,
      now()>=t.timer_started_at+g.minutes*interval '1 minute' AS timer_ready
      FROM griv_tasks t JOIN griv_goals g ON g.id=t.goal_id WHERE t.id=$1 FOR UPDATE OF t,g`,
      [id],
    );
    if (!t || t.goal_status !== 'active') rules.fail('This task is unavailable.');
    let status,
      note = null,
      contentType = null,
      data = null;
    if (action === 'approve' || action === 'reject') {
      if (String(t.partner_id) !== String(userId) || t.status !== 'review')
        rules.fail('This review is unavailable.');
      status = action === 'approve' ? 'verified' : 'rejected';
    } else {
      if (String(t.user_id) !== String(userId) || t.status !== 'pending' || !t.open)
        rules.fail('This task is not open for submission.');
      if (action === 'start' && t.verification === 'timer') {
        await c.query(
          'UPDATE griv_tasks SET timer_started_at=COALESCE(timer_started_at,now()) WHERE id=$1',
          [id],
        );
        return;
      }
      if (action === 'timer' && t.verification === 'timer') {
        if (!t.timer_ready) rules.fail('The required timer has not elapsed.');
        status = 'verified';
      } else if (action === 'location' && t.verification === 'location') {
        if (!rules.checkLocation(t.latitude, t.longitude, body)) {
          await c.query(
            "UPDATE griv_tasks SET note='Location check was inconclusive. Upload photo evidence for your partner before the deadline.' WHERE id=$1",
            [id],
          );
          return;
        }
        status = 'verified';
        note = 'Location proximity confirmed.';
      } else if (action === 'photo' && ['photo', 'location'].includes(t.verification)) {
        contentType = rules.imageType(evidence, body.type);
        if (!contentType) rules.fail('Choose a valid JPEG, PNG or WebP under 1 MB.');
        data = evidence;
        status = 'review';
      } else if (action === 'partner' && t.verification === 'partner') {
        note = String(body.note || '')
          .trim()
          .slice(0, 500);
        if (!note) rules.fail('Describe what you completed.');
        status = 'review';
      } else rules.fail('Use the agreed verification method.');
    }
    const points = status === 'verified' ? 10 : status === 'rejected' ? -t.penalty : 0;
    await c.query(
      `UPDATE griv_tasks SET status=$2,points=$3,submitted_at=COALESCE(submitted_at,now()),
      decided_at=CASE WHEN $2='review' THEN NULL ELSE now() END,
      note=COALESCE($4,note),evidence=CASE WHEN $2='review' THEN $5::bytea ELSE NULL END,
      evidence_type=CASE WHEN $2='review' THEN $6::text ELSE NULL END WHERE id=$1`,
      [id, status, points, note, data, contentType],
    );
    if (['review', 'rejected'].includes(status))
      await c.query(
        'INSERT INTO griv_notices(goal_id,task_id,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
        [t.goal_id, id, status],
      );
  });
}

async function photo(userId, id) {
  const {
    rows: [t],
  } = await pool.query(
    "SELECT t.evidence,t.evidence_type FROM griv_tasks t JOIN griv_goals g ON g.id=t.goal_id WHERE t.id=$1 AND g.partner_id=$2 AND g.status='active' AND t.status='review'",
    [id, userId],
  );
  return t;
}

async function cancel(userId, id) {
  await transaction(async (c) => {
    const result = await c.query(
      "UPDATE griv_goals SET status='cancelled',partner_phone=NULL,partner_sms_consent=FALSE WHERE id=$1 AND (user_id=$2 OR partner_id=$2) AND status IN ('invited','active') RETURNING id",
      [id, userId],
    );
    if (!result.rowCount) rules.fail('Commitment not available.');
    await c.query(
      "UPDATE griv_tasks SET status='cancelled',evidence=NULL,evidence_type=NULL WHERE goal_id=$1 AND status IN ('pending','review')",
      [id],
    );
    await c.query(
      "UPDATE griv_notices SET status='unconfigured' WHERE goal_id=$1 AND status='pending'",
      [id],
    );
  });
}

async function sweep() {
  return transaction(async (c) => {
    await c.query(`WITH expired AS (UPDATE griv_tasks t SET status='missed',points=-g.penalty,decided_at=now()
      FROM griv_goals g WHERE t.goal_id=g.id AND g.status='active' AND t.status='pending' AND t.due_at<=now()
      RETURNING t.id,t.goal_id) INSERT INTO griv_notices(goal_id,task_id,kind) SELECT goal_id,id,'missed' FROM expired ON CONFLICT DO NOTHING`);
    await c.query(`WITH expired AS (UPDATE griv_tasks t SET status='cancelled',points=0,decided_at=now(),evidence=NULL,evidence_type=NULL
      FROM griv_goals g WHERE t.goal_id=g.id AND g.status='active' AND t.status='review' AND t.submitted_at<now()-interval '7 days'
      RETURNING t.id) SELECT count(*) FROM expired`);
    await c.query(
      "UPDATE griv_goals SET status='cancelled',partner_phone=NULL,partner_sms_consent=FALSE WHERE status='active' AND partner_id IS NULL",
    );
    await c.query(
      'UPDATE griv_goals SET partner_phone=NULL,partner_sms_consent=FALSE WHERE partner_id IS NULL AND partner_phone IS NOT NULL',
    );
    await c.query(
      "UPDATE griv_tasks t SET status='cancelled',evidence=NULL,evidence_type=NULL FROM griv_goals g WHERE t.goal_id=g.id AND g.status='cancelled' AND t.status IN ('pending','review')",
    );
    await c.query(
      "UPDATE griv_goals g SET status='finished' WHERE status='active' AND NOT EXISTS(SELECT 1 FROM griv_tasks t WHERE t.goal_id=g.id AND t.status IN ('pending','review'))",
    );
  });
}

module.exports = { create, getInvite, respond, dashboard, mutateTask, photo, cancel, sweep };
