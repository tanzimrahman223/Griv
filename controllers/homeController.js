function showHome(request, response) {
  if (request.query.loggedOut === '1') {
    response.locals.flash = { type: 'success', message: 'You have been logged out securely.' };
  }
  response.render('pages/home', {
    title: 'Griv — Earn your distractions',
    description: 'Gym accountability verified by location and time.',
  });
}

module.exports = { showHome };
