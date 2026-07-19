const { body } = require('express-validator');

const partnerValidators = [
  body('name').trim().isLength({ min: 1, max: 200 }).withMessage('Enter a partner name.'),
  body('email')
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage('Enter a valid partner email.')
    .isLength({ max: 320 }),
];

module.exports = { partnerValidators };
