const { body } = require('express-validator');

const gymValidators = [
  body('name').trim().isLength({ min: 1, max: 200 }).withMessage('Enter a gym name.'),
  body('address').trim().isLength({ min: 1, max: 500 }).withMessage('Enter a valid address.'),
  body('latitude')
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be between -90 and 90.')
    .toFloat(),
  body('longitude')
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be between -180 and 180.')
    .toFloat(),
  body('radius')
    .isInt({ min: 75, max: 300 })
    .withMessage('Verification radius must be between 75 and 300 meters.')
    .toInt(),
  body('confirmReplace')
    .optional({ values: 'falsy' })
    .isIn(['REPLACE'])
    .withMessage('Replacement confirmation is invalid.'),
];

module.exports = gymValidators;
