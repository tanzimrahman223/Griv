function privacy(_request, response) {
  response.render('pages/privacy', {
    title: 'Privacy placeholder | Griv',
    description: 'Draft information about data handled by Griv.',
  });
}
function terms(_request, response) {
  response.render('pages/terms', {
    title: 'Terms placeholder | Griv',
    description: 'Draft terms placeholder for Griv.',
  });
}
module.exports = { privacy, terms };
