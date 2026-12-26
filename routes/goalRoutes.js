const express = require('express');
const crypto = require('node:crypto');
const store = require('../services/goalStore');
const notifications = require('../services/goalNotifications');
const rules = require('../services/goalRules');
const { requireAuthentication } = require('../middleware/authentication');
const { provideCsrfToken, verifyCsrfToken } = require('../middleware/csrf');
const router = express.Router();
const auth = requireAuthentication;
const csrf = verifyCsrfToken;
const page = provideCsrfToken;
const validId = (req, res, next) =>
  /^\d{1,18}$/.test(req.params.id) ? next() : res.sendStatus(404);

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex');
  next();
});
router.get('/', auth, page, async (req, res) => {
  await store.sweep();
  const data = await store.dashboard(req.user.id);
  res.render('commitments/dashboard', {
    title: 'Griv · Today',
    ...data,
    invite: (g) => '/goals/invite/' + g.id + '/' + rules.invitation(g),
    user: req.user,
  });
});
router.get('/new', auth, page, (req, res) =>
  res.render('commitments/new', {
    title: 'Create a commitment · Griv',
    values: {},
    error: null,
    timezone: req.user.timezone || 'UTC',
  }),
);
router.post('/new', auth, csrf, page, async (req, res, next) => {
  try {
    await store.create(req.user, req.body);
    // Delivery happens in the worker; the invite link is available immediately.
    res.redirect('/goals');
  } catch (error) {
    if (error.status !== 422) return next(error);
    res.status(422).render('commitments/new', {
      title: 'Create a commitment · Griv',
      values: req.body,
      error: error.message,
      timezone: req.user.timezone || 'UTC',
    });
  }
});
router.get('/invite/:id/:token', validId, page, async (req, res) => {
  const goal = await store.getInvite(req.params.id, req.params.token);
  res.render('commitments/invite', {
    title: 'Accountability invitation · Griv',
    goal,
    token: req.params.token,
    user: req.user || null,
  });
});
router.post('/invite/:id/:token', validId, auth, csrf, async (req, res) => {
  await store.respond(req.params.id, req.params.token, req.user, req.body);
  res.redirect('/goals');
});
router.post(
  '/tasks/:id/:action',
  validId,
  auth,
  (req, res, next) => {
    if (req.params.action !== 'photo') return csrf(req, res, next);
    const token = req.get('X-CSRF-Token') || '';
    const expected = req.session.csrfToken || '';
    if (
      !/^[a-f0-9]{64}$/.test(token) ||
      !expected ||
      token.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))
    )
      return res.sendStatus(403);
    next();
  },
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '1mb' }),
  async (req, res, next) => {
    const isPhoto = req.params.action === 'photo';
    try {
      await store.mutateTask(
        req.user.id,
        req.params.id,
        req.params.action,
        isPhoto ? { type: req.get('Content-Type') } : req.body,
        isPhoto ? req.body : null,
      );
      if (isPhoto) return res.json({ ok: true });
      req.session.flash = { type: 'success', message: 'Commitment updated.' };
      res.redirect('/goals');
    } catch (error) {
      if (error.status !== 422) return next(error);
      if (isPhoto) return res.status(422).json({ error: error.message });
      req.session.flash = { type: 'error', message: error.message };
      res.redirect('/goals');
    }
  },
);
router.get('/tasks/:id/evidence', validId, auth, async (req, res) => {
  const t = await store.photo(req.user.id, req.params.id);
  if (!t || !t.evidence) return res.sendStatus(404);
  res.type(t.evidence_type).send(t.evidence);
});
router.post('/:id/cancel', validId, auth, csrf, async (req, res) => {
  await store.cancel(req.user.id, req.params.id);
  res.redirect('/goals');
});
router.post('/internal/sweep', require('../middleware/cronAuthentication'), async (_req, res) => {
  await store.sweep();
  await notifications.flush();
  res.json({ status: 'ok' });
});
module.exports = router;
