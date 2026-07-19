function notFoundHandler(request, response) {
  response.status(404).render('errors/404', {
    title: 'Page not found — Griv',
    description: 'The requested page could not be found.',
    path: request.path,
  });
}

module.exports = notFoundHandler;
