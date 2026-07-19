const crypto = require('crypto');

function requestSecurity(request, response, next) {
  request.requestId = crypto.randomUUID();
  response.set('X-Request-ID', request.requestId);
  response.set(
    'Permissions-Policy',
    'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
  );
  next();
}

module.exports = requestSecurity;
