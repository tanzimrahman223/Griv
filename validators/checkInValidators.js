const { body } = require('express-validator');

module.exports = [
  body('latitude')
    .isFloat({ min: -90, max: 90 })
    .withMessage('A valid latitude is required.')
    .toFloat(),
  body('longitude')
    .isFloat({ min: -180, max: 180 })
    .withMessage('A valid longitude is required.')
    .toFloat(),
  body('accuracy')
    .isFloat({ min: 0, max: 10000 })
    .withMessage('Valid location accuracy is required.')
    .toFloat(),
];
