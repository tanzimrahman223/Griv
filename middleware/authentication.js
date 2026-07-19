function requireAuthentication(request, response, next) {
  if (request.isAuthenticated()) return next();
  request.session.flash = { type: 'error', message: 'Log in to continue.' };
  return response.redirect('/login');
}

function requireGuest(request, response, next) {
  if (!request.isAuthenticated()) return next();
  return response.redirect('/dashboard');
}

module.exports = { requireAuthentication, requireGuest };
