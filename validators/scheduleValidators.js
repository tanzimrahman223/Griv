const { body } = require('express-validator');
const { days } = require('../services/scheduleService');

const scheduleValidators = [
  ...days.flatMap(({ weekday }) => [
    body(`required_${weekday}`).optional().isIn(['on']).withMessage('Invalid required-day value.'),
    body(`minutes_${weekday}`)
      .isInt({ min: 15, max: 180 })
      .withMessage('Workout duration must be between 15 and 180 minutes.')
      .toInt(),
  ]),
  body().custom((_value, { req }) => {
    if (!days.some(({ weekday }) => req.body[`required_${weekday}`] === 'on')) {
      throw new Error('Select at least one required workout day.');
    }
    return true;
  }),
];

module.exports = scheduleValidators;
