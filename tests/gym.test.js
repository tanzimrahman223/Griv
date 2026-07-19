process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters';

jest.mock('../models/securityRateLimitRepository', () => ({
  consume: jest
    .fn()
    .mockResolvedValue({ attempt_count: 1, reset_at: new Date(Date.now() + 900000) }),
  clear: jest.fn().mockResolvedValue(),
}));
delete process.env.GOOGLE_MAPS_BROWSER_KEY;

jest.mock('../services/authService', () => ({
  verifyCredentials: jest.fn(),
  registerUser: jest.fn(),
}));
jest.mock('../models/userRepository', () => ({ findUserById: jest.fn() }));
jest.mock('../models/gymRepository', () => ({
  findByUserId: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
}));
jest.mock('../services/gymService', () => ({ saveGym: jest.fn() }));

const request = require('supertest');
const authService = require('../services/authService');
const userRepository = require('../models/userRepository');
const gymRepository = require('../models/gymRepository');
const gymService = require('../services/gymService');
const createApp = require('../app');

const user = { id: 7, first_name: 'Ada', email: 'ada@example.com', timezone: 'UTC' };
const existingGym = {
  id: 9,
  user_id: 7,
  name: 'Old Gym',
  address: '1 Old St',
  latitude: '34.05',
  longitude: '-118.24',
  verification_radius_meters: 150,
};
const validGym = {
  name: 'Iron House',
  address: '10 Main St',
  latitude: '34.0522',
  longitude: '-118.2437',
  radius: '150',
};

function csrfFrom(response) {
  return response.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
}

async function authenticatedAgent(app) {
  const agent = request.agent(app);
  authService.verifyCredentials.mockResolvedValue(user);
  const login = await agent.get('/login');
  await agent
    .post('/login')
    .type('form')
    .send({ email: user.email, password: 'SecureTraining1', _csrf: csrfFrom(login) });
  return agent;
}

describe('gym setup', () => {
  let app;
  beforeEach(() => {
    jest.clearAllMocks();
    userRepository.findUserById.mockResolvedValue(user);
    app = createApp();
  });

  test('creates a gym for the authenticated user', async () => {
    gymRepository.findByUserId.mockResolvedValue(null);
    gymService.saveGym.mockResolvedValue({ id: 9 });
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/gym/setup');
    const response = await agent
      .post('/gym/setup')
      .type('form')
      .send({ ...validGym, _csrf: csrfFrom(form) });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');
    expect(gymService.saveGym).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ latitude: 34.0522, radius: 150 }),
      undefined,
    );
  });

  test('rejects invalid coordinates', async () => {
    gymRepository.findByUserId.mockResolvedValue(null);
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/gym/setup');
    const response = await agent
      .post('/gym/setup')
      .type('form')
      .send({ ...validGym, latitude: '91', _csrf: csrfFrom(form) });

    expect(response.status).toBe(422);
    expect(response.text).toContain('Latitude must be between -90 and 90.');
    expect(gymService.saveGym).not.toHaveBeenCalled();
  });

  test('edits the authenticated user’s existing gym', async () => {
    gymRepository.findByUserId.mockResolvedValue(existingGym);
    gymService.saveGym.mockResolvedValue({ ...existingGym, verification_radius_meters: 200 });
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/gym/setup');
    const response = await agent
      .post('/gym/setup')
      .type('form')
      .send({
        name: existingGym.name,
        address: existingGym.address,
        latitude: existingGym.latitude,
        longitude: existingGym.longitude,
        radius: '200',
        _csrf: csrfFrom(form),
      });

    expect(response.status).toBe(302);
    expect(gymService.saveGym).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ radius: 200 }),
      undefined,
    );
  });

  test('requires authentication and never accepts a user id from the form', async () => {
    const response = await request(app)
      .post('/gym/setup')
      .type('form')
      .send({ ...validGym, userId: 99 });
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
    expect(gymService.saveGym).not.toHaveBeenCalled();
  });

  test('rejects a radius outside 75 to 300 meters', async () => {
    gymRepository.findByUserId.mockResolvedValue(null);
    const agent = await authenticatedAgent(app);
    const form = await agent.get('/gym/setup');
    const response = await agent
      .post('/gym/setup')
      .type('form')
      .send({ ...validGym, radius: '301', _csrf: csrfFrom(form) });
    expect(response.status).toBe(422);
    expect(response.text).toContain('Verification radius must be between 75 and 300 meters.');
  });
});
