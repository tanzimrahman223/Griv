const request = require('supertest');
const pool = require('../config/database');
const createApp = require('../app');
const rules = require('../services/goalRules');

const describeDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;

function csrf(response) {
  const match = response.text.match(/name="_csrf" value="([a-f0-9]+)"/);
  if (!match) throw new Error('CSRF token not found');
  return match[1];
}

describeDatabase('goal flow through actual HTTP routes and templates', () => {
  const app = createApp();
  beforeEach(async () => {
    await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
    await pool.query('TRUNCATE security_rate_limits');
  });
  afterAll(() => pool.end());

  async function register(email, name) {
    const agent = request.agent(app);
    const page = await agent.get('/register');
    const result = await agent
      .post('/register')
      .type('form')
      .send({
        firstName: name,
        lastName: 'Tester',
        email,
        password: 'SecureTraining1',
        passwordConfirmation: 'SecureTraining1',
        _csrf: csrf(page),
      });
    expect(result.status).toBe(302);
    expect(result.headers.location).toBe('/goals');
    return agent;
  }

  test('owner creates a goal, partner accepts, photo is reviewed, rankings update', async () => {
    const owner = await register('owner@example.com', 'Owner');
    const partner = await register('partner@example.com', 'Partner');
    const stranger = await register('stranger@example.com', 'Stranger');
    const page = await owner.get('/goals/new');
    expect(page.status).toBe(200);
    const created = await owner
      .post('/goals/new')
      .type('form')
      .send({
        _csrf: csrf(page),
        title: 'Practice drawing',
        action: 'Draw one study',
        category: 'skill',
        email: 'partner@example.com',
        verification: 'photo',
        minutes: '25',
        penalty: '20',
        duration: '3',
        cadence: 'daily',
        deadline: '22:00',
        timezone: 'UTC',
        agree: 'yes',
      });
    expect(created.status).toBe(302);
    const {
      rows: [g],
    } = await pool.query('SELECT * FROM griv_goals');
    const link = '/goals/invite/' + g.id + '/' + rules.invitation(g);
    const unauthorized = await stranger.get(link);
    expect(unauthorized.text).not.toContain('Practice drawing');
    const invitation = await partner.get(link);
    expect(invitation.status).toBe(200);
    expect(invitation.text).toContain('Practice drawing');
    expect(
      (
        await partner
          .post(link)
          .type('form')
          .send({ _csrf: csrf(invitation), decision: 'accept', consent: 'yes' })
      ).status,
    ).toBe(302);
    const {
      rows: [task],
    } = await pool.query('SELECT * FROM griv_tasks ORDER BY task_date LIMIT 1');
    await pool.query(
      "UPDATE griv_tasks SET opens_at=now()-interval '1 hour',due_at=now()+interval '1 hour' WHERE id=$1",
      [task.id],
    );
    const today = await owner.get('/goals');
    expect(today.status).toBe(200);
    expect(today.text).toContain('Practice drawing');
    const bytes = Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const uploaded = await owner
      .post('/goals/tasks/' + task.id + '/photo')
      .set('Content-Type', 'image/jpeg')
      .set('X-CSRF-Token', csrf(today))
      .send(bytes);
    expect(uploaded.status).toBe(200);
    expect((await stranger.get('/goals/tasks/' + task.id + '/evidence')).status).toBe(404);
    expect((await partner.get('/goals/tasks/' + task.id + '/evidence')).status).toBe(200);
    const review = await partner.get('/goals');
    expect(review.text).toContain('Practice drawing');
    expect(
      (
        await partner
          .post('/goals/tasks/' + task.id + '/approve')
          .type('form')
          .send({ _csrf: csrf(review) })
      ).status,
    ).toBe(302);
    expect((await partner.get('/goals/tasks/' + task.id + '/evidence')).status).toBe(404);
    const final = await owner.get('/goals');
    expect(final.text).toContain('1,010');
    expect(final.text).toContain('Verified');
  });
});
