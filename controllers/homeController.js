function showHome(request, response) {
  if (request.query.loggedOut === '1') {
    response.locals.flash = { type: 'success', message: 'You have been logged out securely.' };
  }
  response.render('pages/home', {
    title: 'Griv — Keep your word',
    description:
      'Accountability for goals that matter, with verified progress and trusted partners.',
  });
}

module.exports = { showHome };
