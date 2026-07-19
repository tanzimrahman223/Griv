jest.mock('../config/database');
jest.mock('../utils/logger');
const pool = require('../config/database');
const logger = require('../utils/logger');
const controller = require('../controllers/healthController');

function response() {
  return {
    set: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
}

describe('health readiness', () => {
  beforeEach(() => jest.clearAllMocks());
  test('returns 503 without leaking database errors', async () => {
    pool.query.mockRejectedValue(
      Object.assign(new Error('secret host failed'), { code: 'ECONNREFUSED' }),
    );
    const result = response();
    await controller.showHealth({ requestId: 'request-1' }, result);
    expect(result.status).toHaveBeenCalledWith(503);
    expect(result.json).toHaveBeenCalledWith({
      status: 'unavailable',
      service: 'griv',
      database: 'unavailable',
    });
    expect(logger.error).toHaveBeenCalledWith(
      'health_check_failed',
      expect.not.objectContaining({ message: expect.anything() }),
    );
  });
});
