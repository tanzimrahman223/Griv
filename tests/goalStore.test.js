const pool = require('../config/database');
const store = require('../services/goalStore');
const rules = require('../services/goalRules');
const { insertUser } = require('./helpers/factories');

const describeDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDatabase('general commitments', () => {
  let owner, partner, goal;
  beforeEach(async () => {
    await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
    owner = await insertUser(pool);
    partner = await insertUser(pool);
    goal = await store.create(owner, {
      title: 'Learn circuits',
      action: 'Solve one circuit exercise',
      email: partner.email,
      category: 'study',
      verification: 'timer',
      minutes: '1',
      penalty: '20',
      duration: '3',
      cadence: 'daily',
      deadline: '22:00',
      timezone: 'UTC',
      agree: 'yes',
    });
  });
  afterAll(() => pool.end());

  async function accept() {
    await store.respond(goal.id, rules.invitation(goal), partner, {
      decision: 'accept',
      consent: 'yes',
    });
    const { rows } = await pool.query(
      'SELECT * FROM griv_tasks WHERE goal_id=$1 ORDER BY task_date',
      [goal.id],
    );
    return rows;
  }

  test('requires the correct invited account and schedules tasks only after acceptance', async () => {
    await expect(
      store.respond(goal.id, rules.invitation(goal), owner, {
        decision: 'accept',
        consent: 'yes',
      }),
    ).rejects.toThrow();
    const tasks = await accept();
    expect(tasks).toHaveLength(3);
    expect(tasks[0].status).toBe('pending');
  });

  test('timer cannot award points before it elapses or twice', async () => {
    const [task] = await accept();
    await pool.query(
      "UPDATE griv_tasks SET opens_at=now()-interval '2 hours',due_at=now()+interval '2 hours' WHERE id=$1",
      [task.id],
    );
    await expect(store.mutateTask(owner.id, task.id, 'timer', {})).rejects.toThrow();
    await store.mutateTask(owner.id, task.id, 'start', {});
    await pool.query(
      "UPDATE griv_tasks SET timer_started_at=now()-interval '2 minutes' WHERE id=$1",
      [task.id],
    );
    await store.mutateTask(owner.id, task.id, 'timer', {});
    await expect(store.mutateTask(owner.id, task.id, 'timer', {})).rejects.toThrow();
    const result = await store.dashboard(owner.id);
    expect(Number(result.ranking.find((r) => String(r.id) === String(owner.id)).points)).toBe(1010);
  });

  test('missed deadlines apply one penalty and queue one notice', async () => {
    const [task] = await accept();
    await pool.query(
      "UPDATE griv_tasks SET opens_at=now()-interval '2 hours',due_at=now()-interval '1 hour' WHERE id=$1",
      [task.id],
    );
    await store.sweep();
    await store.sweep();
    const {
      rows: [t],
    } = await pool.query('SELECT status, points FROM griv_tasks WHERE id=$1', [task.id]);
    expect(t).toEqual({ status: 'missed', points: -20 });
    const result = await pool.query(
      "SELECT * FROM griv_notices WHERE task_id=$1 AND kind='missed'",
      [task.id],
    );
    expect(result.rowCount).toBe(1);
  });

  test('photo evidence is accessible only to the accepted partner and erased after review', async () => {
    const [task] = await accept();
    await pool.query("UPDATE griv_goals SET verification='photo' WHERE id=$1", [goal.id]);
    await pool.query(
      "UPDATE griv_tasks SET opens_at=now()-interval '1 hour',due_at=now()+interval '1 hour' WHERE id=$1",
      [task.id],
    );
    const bytes = Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    await store.mutateTask(owner.id, task.id, 'photo', { type: 'image/jpeg' }, bytes);
    expect(await store.photo(owner.id, task.id)).toBeUndefined();
    expect((await store.photo(partner.id, task.id)).evidence).toEqual(bytes);
    await expect(store.mutateTask(owner.id, task.id, 'approve', {})).rejects.toThrow();
    await store.mutateTask(partner.id, task.id, 'approve', {});
    expect(await store.photo(partner.id, task.id)).toBeUndefined();
  });
  test('uncertain GPS requires private photo evidence before partner review', async () => {
    const [task] = await accept();
    await pool.query(
      "UPDATE griv_goals SET verification='location',latitude=34,longitude=-118 WHERE id=$1",
      [goal.id],
    );
    await pool.query(
      "UPDATE griv_tasks SET opens_at=now()-interval '1 hour',due_at=now()+interval '1 hour' WHERE id=$1",
      [task.id],
    );
    await store.mutateTask(owner.id, task.id, 'location', {
      latitude: 34,
      longitude: -118,
      accuracy: 200,
    });
    const {
      rows: [t],
    } = await pool.query('SELECT status,note,points FROM griv_tasks WHERE id=$1', [task.id]);
    expect(t.status).toBe('pending');
    expect(t.note).toContain('Upload photo evidence');
    expect(t.points).toBe(0);
    const bytes = Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    await store.mutateTask(owner.id, task.id, 'photo', { type: 'image/jpeg' }, bytes);
    expect((await store.photo(partner.id, task.id)).evidence).toEqual(bytes);
  });
});
