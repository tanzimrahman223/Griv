const crypto = require('crypto');

function createToken(request) {
  if (!request.session.csrfToken)
    request.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return request.session.csrfToken;
}

function provideCsrfToken(request, response, next) {
  response.locals.csrfToken = createToken(request);
  next();
}

function verifyCsrfToken(request, _response, next) {
  const expected = request.session.csrfToken;
  const supplied =
    request.body && typeof request.body === 'object' && typeof request.body._csrf === 'string'
      ? request.body._csrf
      : '';
  const valid =
    expected &&
    supplied.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));

  if (!valid) {
    const error = new Error('Your form expired. Refresh the page and try again.');
    error.status = 403;
    return next(error);
  }
  return next();
}

module.exports = { provideCsrfToken, verifyCsrfToken };
