jest.mock('../utils/logger');
const logger = require('../utils/logger');
const requestLogger = require('../middleware/requestLogger');

describe('structured request logging', () => {
  const originalEnvironment = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnvironment;
    jest.clearAllMocks();
  });

  test('logs bounded request metadata in production', () => {
    process.env.NODE_ENV = 'production';
    let finish;
    const response = {
      statusCode: 204,
      on: jest.fn((event, callback) => {
        if (event === 'finish') finish = callback;
      }),
    };
    const request = {
      requestId: 'request-id',
      method: 'GET',
      path: '/health',
      get: jest.fn().mockReturnValue('edge-ray-id'),
    };
    const next = jest.fn();
    requestLogger(request, response, next);
    finish();
    expect(next).toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'http_request',
      expect.objectContaining({
        requestId: 'request-id',
        method: 'GET',
        path: '/health',
        status: 204,
        cfRay: 'edge-ray-id',
      }),
    );
  });
});
