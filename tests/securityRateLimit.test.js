jest.mock('../models/securityRateLimitRepository');
const repository = require('../models/securityRateLimitRepository');
const authRateLimit = require('../middleware/authRateLimit');

describe('persistent authentication rate limiting', () => {
  beforeEach(() => jest.clearAllMocks());

  test('stores an HMAC key rather than a raw client IP', async () => {
    repository.consume.mockResolvedValue({
      attempt_count: 1,
      reset_at: new Date(Date.now() + 900000),
    });
    const response = { set: jest.fn(), on: jest.fn() };
    const next = jest.fn();
    await authRateLimit({ ip: '203.0.113.7' }, response, next);
    const storedKey = repository.consume.mock.calls[0][0];
    expect(storedKey).toMatch(/^[a-f0-9]{64}$/);
    expect(storedKey).not.toContain('203.0.113.7');
    expect(next).toHaveBeenCalledWith();
  });

  test('blocks attempts over the shared database limit', async () => {
    repository.consume.mockResolvedValue({
      attempt_count: 11,
      reset_at: new Date(Date.now() + 60000),
    });
    const send = jest.fn();
    const response = { set: jest.fn(), on: jest.fn(), status: jest.fn(() => ({ send })) };
    await authRateLimit({ ip: '203.0.113.8' }, response, jest.fn());
    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.set).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });
});
