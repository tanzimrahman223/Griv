const { body } = require('express-validator');

const normalizeEmail = body('email')
  .trim()
  .isEmail()
  .withMessage('Enter a valid email address.')
  .normalizeEmail({ gmail_remove_dots: false });

const registrationValidators = [
  body('firstName').trim().isLength({ min: 1, max: 100 }).withMessage('Enter your first name.'),
  body('lastName').trim().isLength({ min: 1, max: 100 }).withMessage('Enter your last name.'),
  normalizeEmail,
  body('password')
    .isLength({ min: 12, max: 128 })
    .withMessage('Password must be between 12 and 128 characters.')
    .matches(/[a-z]/)
    .withMessage('Password must include a lowercase letter.')
    .matches(/[A-Z]/)
    .withMessage('Password must include an uppercase letter.')
    .matches(/[0-9]/)
    .withMessage('Password must include a number.'),
  body('passwordConfirmation').custom((value, { req }) => {
    if (value !== req.body.password) throw new Error('Passwords must match.');
    return true;
  }),
];

const loginValidators = [
  normalizeEmail,
  body('password').isString().notEmpty().withMessage('Enter your password.'),
];

module.exports = { registrationValidators, loginValidators };
