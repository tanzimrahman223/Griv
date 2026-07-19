function exposeViewLocals(request, response, next) {
  response.locals.currentUser = request.user || null;
  response.locals.flash = request.session.flash || null;
  response.locals.csrfToken = '';
  response.locals.currentPath = request.path;
  delete request.session.flash;
  next();
}

module.exports = exposeViewLocals;
